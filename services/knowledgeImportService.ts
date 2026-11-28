import { GoogleGenAI } from '@google/genai';
import {
  CONTENT_BANK_PUBLISHABLE_KEY,
  CONTENT_BANK_SUPABASE_URL,
  getContentAdminAccessToken,
} from './supabaseAdminAuthService';
import type { LogEntry } from './geminiService';
import { DEFAULT_NVIDIA_MODEL, getProviderSettings } from './appSettingsService';
import { callTextProvider, resolveGenerationPlan, resolveProviderCredential } from './providerChatService';
import { GEMINI_TEXT_MODELS } from '../supabase/functions/_shared/gemini-models';

const TEXT_MODELS = GEMINI_TEXT_MODELS;
const SAVE_KNOWLEDGE_URL = `${CONTENT_BANK_SUPABASE_URL}/functions/v1/save-knowledge`;

export interface KnowledgeAtom {
  knowledge_type: 'vocabulary' | 'grammar' | 'expression' | 'collocation' | 'concept' | 'dialogue_pattern' | 'reading_pattern' | 'listening_pattern' | 'workplace' | 'culture' | 'safety' | 'law' | 'sign' | 'form' | 'other';
  canonical_key: string;
  label_ko?: string;
  label_mm?: string;
  content_ko?: string;
  content_mm?: string;
  examples?: any[];
  attributes?: Record<string, any>;
  tags?: string[];
  difficulty?: 'easy' | 'medium' | 'hard';
  priority?: number;
}

export interface KnowledgeImportResult {
  success: true;
  chapterNumber: number;
  book: number;
  savedCount: number;
  skippedCount: number;
  source?: { id: string; title: string } | null;
}

function sanitizeKey(value?: string) {
  return (value || '').replace(/[^\x20-\x7E]/g, '').trim();
}

function cleanJson(value: string) {
  const clean = (value || '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  return start >= 0 && end >= start ? clean.slice(start, end + 1) : clean;
}

async function geminiText(apiKey: string, parts: any[], config: any = {}) {
  const models = Array.from(new Set([getProviderSettings().geminiModel, ...TEXT_MODELS].filter(Boolean)));
  let lastError: any = null;
  for (const model of models) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({ model, contents: { parts }, config });
      const text = response?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return text;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('Gemini extraction failed.');
}

async function callGlm(apiKey: string, nvidiaModel: string, prompt: string) {
  const response = await fetch('/api/glm-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey, model: nvidiaModel, prompt }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `GLM request failed (${response.status})`);
  return data?.choices?.[0]?.message?.content || '';
}

const ATOM_SCHEMA = `{
  "items": [
    {
      "knowledge_type": "vocabulary | grammar | expression | collocation | concept | dialogue_pattern | reading_pattern | listening_pattern | workplace | culture | safety | law | sign | form | other",
      "canonical_key": "short stable Korean-first identifier",
      "label_ko": "short Korean label",
      "label_mm": "short Myanmar label when useful",
      "content_ko": "concise Korean knowledge statement, not a copied long passage",
      "content_mm": "clear Myanmar meaning/explanation",
      "examples": [{"kr":"short original example","mm":"Myanmar translation"}],
      "attributes": {},
      "tags": ["eps-topik"],
      "difficulty": "easy | medium | hard",
      "priority": 1
    }
  ]
}`;

export async function extractKnowledgeAtoms(
  chapter: number,
  sourceText: string,
  imageData: { mimeType: string; base64: string } | null,
  geminiApiKey: string,
  glmApiKey?: string,
  nvidiaModel?: string,
  onProgress?: (entry: LogEntry) => void,
): Promise<KnowledgeAtom[]> {
  const geminiKey = sanitizeKey(geminiApiKey);
  const glmKey = sanitizeKey(glmApiKey);
  const selectedNvidiaModel = /^[A-Za-z0-9._/-]{3,128}$/.test((nvidiaModel || '').trim())
    ? (nvidiaModel || '').trim()
    : DEFAULT_NVIDIA_MODEL;
  const settingsSnapshot = getProviderSettings();
  const effectiveSettings = {
    ...settingsSnapshot,
    geminiApiKey: geminiKey || settingsSnapshot.geminiApiKey,
    glmApiKey: glmKey || settingsSnapshot.glmApiKey,
    nvidiaModel: selectedNvidiaModel,
  };
  const plan = resolveGenerationPlan(effectiveSettings);
  const primaryProvider = plan.generator || resolveProviderCredential('gemini', effectiveSettings) || resolveProviderCredential('nvidia', effectiveSettings);
  const reviewerProvider = plan.reviewer || primaryProvider;

  if (!geminiKey && !primaryProvider) throw new Error('Save an AI provider API key in Settings first.');

  const log = (step: string, model: string, status: LogEntry['status']) => onProgress?.({ step, model, status, time: new Date().toLocaleTimeString() });
  let faithfulSource = sourceText.trim();

  if (imageData) {
    if (!geminiKey) throw new Error('Gemini API key is required to extract text from attached images.');
    log('Reading Source', 'Gemini Vision', 'running');
    faithfulSource = await geminiText(geminiKey, [
      { text: `Faithfully extract the Korean educational content from this attached image or PDF for EPS-TOPIK Chapter ${chapter}. Keep headings, vocabulary, grammar points, short examples, signs, procedures, and factual statements. Do not invent missing text. User notes: ${sourceText || '(none)'}` },
      { inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } },
    ]);
    log('Reading Source', 'Gemini Vision', 'done');
  }

  if (!faithfulSource) throw new Error('Paste source content or attach a source image.');

  const extractionPrompt = `Convert this EPS-TOPIK Chapter ${chapter} source into compact reusable KNOWLEDGE ATOMS.
Rules:
- Be source-faithful. Never invent a fact that is not supported by the source.
- Do NOT store or reproduce long textbook passages. Normalize concepts, vocabulary, grammar, expressions, procedures, signs, culture/workplace facts and short patterns.
- Short source terms/phrases are okay. Examples should be short and preferably newly phrased while preserving the source concept.
- Burmese must be natural and precise.
- canonical_key must be stable and concise, preferably based on the Korean term/pattern.
- Split different meanings/rules into separate atoms when useful.
- priority 1 is essential/high-frequency; 5 is low priority.
- Return at most 100 useful atoms. Avoid duplicates.

SOURCE:
${faithfulSource}

OUTPUT JSON ONLY:
${ATOM_SCHEMA}`;

  let draft = '';
  if (effectiveSettings.activeProvider !== 'auto' && primaryProvider) {
    log('Extracting Knowledge', primaryProvider.label, 'running');
    draft = await callTextProvider(primaryProvider, extractionPrompt, { jsonMode: true });
    log('Extracting Knowledge', primaryProvider.label, 'done');
  } else if (glmKey) {
    try {
      log('Extracting Knowledge', `NVIDIA ${selectedNvidiaModel}`, 'running');
      draft = await callGlm(glmKey, selectedNvidiaModel, extractionPrompt);
      log('Extracting Knowledge', `NVIDIA ${selectedNvidiaModel}`, 'done');
    } catch {
      log('Extracting Knowledge', 'Gemini fallback', 'running');
      draft = await geminiText(geminiKey, [{ text: extractionPrompt }], { responseMimeType: 'application/json' });
      log('Extracting Knowledge', 'Gemini fallback', 'done');
    }
  } else if (geminiKey) {
    log('Extracting Knowledge', 'Gemini', 'running');
    draft = await geminiText(geminiKey, [{ text: extractionPrompt }], { responseMimeType: 'application/json' });
    log('Extracting Knowledge', 'Gemini', 'done');
  } else if (primaryProvider) {
    log('Extracting Knowledge', primaryProvider.label, 'running');
    draft = await callTextProvider(primaryProvider, extractionPrompt, { jsonMode: true });
    log('Extracting Knowledge', primaryProvider.label, 'done');
  }

  const qaPrompt = `Independently verify these EPS-TOPIK knowledge atoms against the source.
Delete hallucinated or duplicate atoms. Fix Korean grammar and Myanmar meaning. Do not copy long source passages. Keep only knowledge directly supported by the source. Return JSON only using the same schema.

SOURCE:
${faithfulSource}

DRAFT:
${draft}

SCHEMA:
${ATOM_SCHEMA}`;

  const qaTarget = effectiveSettings.activeProvider === 'auto' && geminiKey
    ? resolveProviderCredential('gemini', effectiveSettings)
    : (reviewerProvider || resolveProviderCredential('gemini', effectiveSettings));
  let reviewed = draft;
  if (qaTarget) {
    log('Knowledge QA', qaTarget.label, 'running');
    reviewed = await callTextProvider(qaTarget, qaPrompt, { jsonMode: true });
    log('Knowledge QA', qaTarget.label, 'done');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(cleanJson(reviewed));
  } catch {
    throw new Error('Knowledge JSON could not be parsed.');
  }

  const items = Array.isArray(parsed?.items) ? parsed.items.slice(0, 100) : [];
  if (items.length === 0) throw new Error('No reliable knowledge atoms were extracted from the source.');
  return items as KnowledgeAtom[];
}

export async function saveKnowledgeAtoms(chapterNumber: number, items: KnowledgeAtom[], sourceLocation?: string): Promise<KnowledgeImportResult> {
  const accessToken = await getContentAdminAccessToken();
  if (!accessToken) throw new Error('Admin login required before saving Chapter Knowledge.');

  const response = await fetch(SAVE_KNOWLEDGE_URL, {
    method: 'POST',
    headers: {
      apikey: CONTENT_BANK_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ chapterNumber, items, sourceLocation: sourceLocation || null }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `Knowledge save failed (${response.status})`);
  return data as KnowledgeImportResult;
}
