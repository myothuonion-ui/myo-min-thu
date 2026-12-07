import { GoogleGenAI } from '@google/genai';
import { ListeningData } from '../types';
import type { LogEntry } from './geminiService';
import { DEFAULT_NVIDIA_MODEL, getListeningVoiceSettings, getProviderSettings } from './appSettingsService';
import { assertValidGeneratedContent } from './generationValidationService';
import { callTextProvider, resolveGenerationPlan, resolveProviderCredential } from './providerChatService';
import { GEMINI_TEXT_MODELS } from '../supabase/functions/_shared/gemini-models';
import { shuffleQuestionOptions } from '../supabase/functions/_shared/exam-brain';

const TEXT_MODELS = GEMINI_TEXT_MODELS;
const TTS_MODEL = 'gemini-3.1-flash-tts-preview';

function sanitizeKey(value?: string): string {
  return (value || '').replace(/[^\x20-\x7E]/g, '').trim();
}

function cleanJson(value: string): string {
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
  throw lastError || new Error('All Gemini text models failed.');
}

async function callGlm(glmApiKey: string, nvidiaModel: string, prompt: string): Promise<string> {
  const response = await fetch('/api/glm-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey: glmApiKey, model: nvidiaModel, prompt }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `GLM request failed (${response.status})`);
  return data?.choices?.[0]?.message?.content || '';
}

function pcmToWavBase64(pcmBase64: string, sampleRate = 24000, channels = 1, bitsPerSample = 16): string {
  const binary = atob(pcmBase64);
  const pcm = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) pcm[i] = binary.charCodeAt(i);

  const headerSize = 44;
  const buffer = new ArrayBuffer(headerSize + pcm.length);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };

  const blockAlign = channels * bitsPerSample / 8;
  const byteRate = sampleRate * blockAlign;
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeText(36, 'data');
  view.setUint32(40, pcm.length, true);
  bytes.set(pcm, headerSize);

  let result = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    result += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return btoa(result);
}

async function generateTts(apiKey: string, content: ListeningData): Promise<string> {
  const ai = new GoogleGenAI({ apiKey });
  const isDouble = content.speaker_mode === 'double';
  const voices = getListeningVoiceSettings();
  const ttsInput = isDouble
    ? `${voices.direction} Read this Korean EPS-TOPIK dialogue naturally. Do not read the speaker labels aloud.\n\n${content.transcript_kr}`
    : `${voices.direction} Read the following Korean EPS-TOPIK listening text naturally.\n\n${content.transcript_kr}`;

  const speechConfig: any = isDouble
    ? {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: [
            { speaker: 'Man', voiceConfig: { prebuiltVoiceConfig: { voiceName: voices.manVoice } } },
            { speaker: 'Woman', voiceConfig: { prebuiltVoiceConfig: { voiceName: voices.womanVoice } } },
          ],
        },
      }
    : { voiceConfig: { prebuiltVoiceConfig: { voiceName: voices.singleVoice } } };

  const response = await ai.models.generateContent({
    model: TTS_MODEL,
    contents: [{ parts: [{ text: ttsInput }] }],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig,
    } as any,
  });

  const pcmBase64 = response?.candidates?.[0]?.content?.parts?.find((part: any) => part?.inlineData?.data)?.inlineData?.data;
  if (!pcmBase64) throw new Error('Gemini TTS returned no audio data.');
  return pcmToWavBase64(pcmBase64);
}

export async function regenerateListeningAudio(content: ListeningData, geminiApiKey: string): Promise<ListeningData> {
  const geminiKey = sanitizeKey(geminiApiKey);
  if (!geminiKey) throw new Error('Save your Gemini API key in Settings first.');
  const voices = getListeningVoiceSettings();
  return {
    ...content,
    audio_base64: await generateTts(geminiKey, content),
    audio_mime_type: 'audio/wav',
    tts_model: TTS_MODEL,
    tts_voice: content.speaker_mode === 'double' ? `${voices.manVoice} + ${voices.womanVoice}` : voices.singleVoice,
  };
}

export async function generateListeningVoiceSample(
  text: string,
  speakerMode: 'single' | 'double',
  geminiApiKey: string,
): Promise<{ audioBase64: string; audioMimeType: 'audio/wav'; voiceLabel: string }> {
  const geminiKey = sanitizeKey(geminiApiKey);
  if (!geminiKey) throw new Error('Save your Gemini API key in Settings first.');
  const cleanText = text.trim();
  if (!cleanText) throw new Error('Enter Korean sample text first.');
  const transcript = speakerMode === 'double'
    ? (/^(Man|Woman):/m.test(cleanText) ? cleanText : `Man: ${cleanText}\nWoman: 네, 알겠습니다.`)
    : cleanText.replace(/^(Man|Woman):\s*/gm, '');
  const sample: ListeningData = {
    type: 'listening',
    title: 'Voice sample',
    listening_type: speakerMode === 'double' ? 'dialogue' : 'single_statement',
    speaker_mode: speakerMode,
    transcript_kr: transcript,
    question_text: 'Voice sample',
    options: [1, 2, 3, 4].map((id) => ({ id, text: String(id) })),
    correct_answer: '1',
    explanation_mm: 'အသံစမ်းသပ်မှု',
  };
  const voices = getListeningVoiceSettings();
  return {
    audioBase64: await generateTts(geminiKey, sample),
    audioMimeType: 'audio/wav',
    voiceLabel: speakerMode === 'double' ? `${voices.manVoice} + ${voices.womanVoice}` : voices.singleVoice,
  };
}

const LISTENING_SCHEMA = `{
  "type": "listening",
  "title": "다음을 듣고 물음에 답하십시오.",
  "listening_type": "single_statement | question_response | dialogue",
  "speaker_mode": "single | double",
  "transcript_kr": "For double speaker, use exact labels Man: and Woman: on separate turns. For single speaker, no label.",
  "question_text": "Korean EPS-TOPIK listening question",
  "options": [
    { "id": 1, "text": "Option 1" },
    { "id": 2, "text": "Option 2" },
    { "id": 3, "text": "Option 3" },
    { "id": 4, "text": "Option 4" }
  ],
  "correct_answer": "Exact text of the correct option",
  "explanation_mm": "Myanmar explanation of why the answer is correct and why distractors are wrong",
  "vocabulary": [{ "word": "Korean word", "meaning": "Myanmar meaning" }]
}`;

export async function generateListeningContent(
  sourceInput: string,
  imageData: { mimeType: string; base64: string } | null,
  geminiApiKey: string,
  glmApiKey?: string,
  nvidiaModel?: string,
  onProgress?: (log: LogEntry) => void,
  options: { includeAudio?: boolean } = {},
): Promise<ListeningData> {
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

  if (options.includeAudio && !geminiKey) throw new Error('Gemini API key is required for Listening TTS audio.');
  if (!geminiKey && !primaryProvider) throw new Error('Save an AI provider API key in Settings first.');

  const log = (step: string, model: string, status: LogEntry['status']) => {
    onProgress?.({ step, model, status, time: new Date().toLocaleTimeString() });
  };

  let normalized = sourceInput.trim();
  if (imageData) {
    if (!geminiKey) throw new Error('Gemini API key is required to read attached images.');
    log('Reading Source', 'Gemini Vision', 'running');
    const extracted = await geminiText(geminiKey, [
      { text: `Extract the Korean learning content and important visual context from this image accurately. User instruction: ${sourceInput || 'Create an EPS-TOPIK listening item from this source.'}` },
      { inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } },
    ]);
    log('Reading Source', 'Gemini Vision', 'done');
    normalized = `User instruction: ${sourceInput}\nExtracted source: ${extracted}`;
  }

  if (!normalized) {
    normalized = 'FULL AUTO: Create one original practical EPS-TOPIK listening item. Randomly choose a common daily-life, workplace, safety, transport, shopping, housing, or public-service situation suitable for Myanmar EPS learners.';
  }

  const brainPrompt = `You are a master EPS-TOPIK listening-question writer for Myanmar learners.
Create ONE original, realistic EPS-TOPIK listening question based only on the supplied source concepts.
Do not copy long textbook passages verbatim. Preserve factual meaning while writing a new exam-style item.
Use practical daily-life or workplace Korean suitable for EPS-TOPIK.
Exactly four options and exactly one correct answer.
For double-speaker dialogue, transcript_kr MUST label every turn with exactly "Man:" or "Woman:" so the TTS engine can assign voices.
For single-speaker audio, do not use speaker labels.
Myanmar explanation must be natural and clear.
Internally solve the question and rewrite it if two options are plausible.
Keep transcript_kr under 500 characters, each option under 90 characters, explanation_mm under 700 characters, and vocabulary at 6 items or fewer.

SOURCE:
${normalized}

OUTPUT JSON:
${LISTENING_SCHEMA}`;

  let draft = '';
  if (effectiveSettings.activeProvider !== 'auto' && primaryProvider) {
    log('Writing Listening Question', primaryProvider.label, 'running');
    draft = await callTextProvider(primaryProvider, brainPrompt, { jsonMode: true });
    log('Writing Listening Question', primaryProvider.label, 'done');
  } else if (glmKey) {
    try {
      log('Writing Listening Question', `NVIDIA ${selectedNvidiaModel}`, 'running');
      draft = await callGlm(glmKey, selectedNvidiaModel, brainPrompt);
      log('Writing Listening Question', `NVIDIA ${selectedNvidiaModel}`, 'done');
    } catch {
      log('Writing Listening Question', 'Gemini fallback', 'running');
      draft = await geminiText(geminiKey, [{ text: brainPrompt }], { responseMimeType: 'application/json' });
      log('Writing Listening Question', 'Gemini fallback', 'done');
    }
  } else if (geminiKey) {
    log('Writing Listening Question', 'Gemini', 'running');
    draft = await geminiText(geminiKey, [{ text: brainPrompt }], { responseMimeType: 'application/json' });
    log('Writing Listening Question', 'Gemini', 'done');
  } else if (primaryProvider) {
    log('Writing Listening Question', primaryProvider.label, 'running');
    draft = await callTextProvider(primaryProvider, brainPrompt, { jsonMode: true });
    log('Writing Listening Question', primaryProvider.label, 'done');
  }

  const reviewPrompt = `You are the final EPS-TOPIK judge. Independently verify this listening item against the source.
Fix Korean naturalness, grammar, answer uniqueness, distractor quality, and Myanmar explanation.
Keep exactly four options. Keep transcript short enough for a realistic EPS-TOPIK listening item.
Enforce transcript_kr under 500 characters, every option under 90 characters, explanation_mm under 700 characters, and vocabulary at 6 items or fewer.
If speaker_mode is double, preserve exact Man:/Woman: labels. If single, remove labels.
Return only valid JSON matching the schema.

SOURCE:
${normalized}

DRAFT:
${draft}

SCHEMA:
${LISTENING_SCHEMA}`;

  const qaTarget = effectiveSettings.activeProvider === 'auto' && geminiKey
    ? resolveProviderCredential('gemini', effectiveSettings)
    : (reviewerProvider || resolveProviderCredential('gemini', effectiveSettings));
  let reviewed = draft;
  if (qaTarget) {
    log('Independent QA', qaTarget.label, 'running');
    reviewed = await callTextProvider(qaTarget, reviewPrompt, { jsonMode: true });
    log('Independent QA', qaTarget.label, 'done');
  }

  let parsed: ListeningData;
  try {
    parsed = JSON.parse(cleanJson(reviewed));
  } catch {
    throw new Error('Listening question JSON could not be parsed.');
  }

  parsed.type = 'listening';
  parsed.options = (parsed.options || []).slice(0, 4).map((option: any, index: number) => ({ id: index + 1, text: String(option?.text ?? option ?? '') }));
  parsed = shuffleQuestionOptions(parsed);
  assertValidGeneratedContent(parsed);

  if (options.includeAudio) try {
    log('Generating Audio', 'Gemini TTS', 'running');
    parsed.audio_base64 = await generateTts(geminiKey, parsed);
    parsed.audio_mime_type = 'audio/wav';
    parsed.tts_model = TTS_MODEL;
    const voices = getListeningVoiceSettings();
    parsed.tts_voice = parsed.speaker_mode === 'double' ? `${voices.manVoice} + ${voices.womanVoice}` : voices.singleVoice;
    log('Generating Audio', 'Gemini TTS', 'done');
  } catch (error) {
    log('Generating Audio', 'Gemini TTS', 'error');
    console.warn('Listening TTS failed:', error);
  }

  return parsed;
}
