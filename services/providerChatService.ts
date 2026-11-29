import { GoogleGenAI } from '@google/genai';
import {
  EXTRA_PROVIDER_IDS,
  PROVIDER_META,
  sanitizeModelId,
  sanitizeProviderBaseUrl,
  type AiProviderId,
} from '../supabase/functions/_shared/ai-providers';
import { GEMINI_TEXT_MODELS } from '../supabase/functions/_shared/gemini-models';
import { getProviderSettings, type ProviderSettings } from './appSettingsService';

export interface ProviderCredential {
  provider: AiProviderId;
  label: string;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

function cleanKey(value?: string) {
  return String(value ?? '').replace(/[^\x20-\x7E]/g, '').trim();
}

export function resolveProviderCredential(
  provider: AiProviderId,
  settings: ProviderSettings = getProviderSettings(),
): ProviderCredential | null {
  if (provider === 'gemini') {
    const key = cleanKey(settings.geminiApiKey);
    if (!key) return null;
    return {
      provider: 'gemini',
      label: `Gemini ${settings.geminiModel || PROVIDER_META.gemini.defaultModel}`,
      apiKey: key,
      model: sanitizeModelId(settings.geminiModel, PROVIDER_META.gemini.defaultModel),
    };
  }
  if (provider === 'nvidia') {
    const key = cleanKey(settings.glmApiKey);
    if (!key) return null;
    return {
      provider: 'nvidia',
      label: `NVIDIA ${settings.nvidiaModel || PROVIDER_META.nvidia.defaultModel}`,
      apiKey: key,
      model: sanitizeModelId(settings.nvidiaModel, PROVIDER_META.nvidia.defaultModel),
    };
  }
  const extra = settings.providers[provider];
  if (!extra) return null;
  const key = cleanKey(extra.apiKey);
  if (!key) return null;
  const model = sanitizeModelId(extra.model, PROVIDER_META[provider].defaultModel);
  if (!model) return null;
  const baseUrl = provider === 'custom' ? sanitizeProviderBaseUrl(extra.baseUrl) : PROVIDER_META[provider].baseUrl;
  if (provider === 'custom' && !baseUrl) return null;
  return {
    provider,
    label: `${PROVIDER_META[provider].label} (${model})`,
    apiKey: key,
    model,
    baseUrl,
  };
}

export function resolveGenerationPlan(
  settings: ProviderSettings = getProviderSettings(),
): { generator: ProviderCredential | null; reviewer: ProviderCredential | null } {
  const available = (id: AiProviderId) => resolveProviderCredential(id, settings);
  let generator: ProviderCredential | null = null;

  if (settings.activeProvider !== 'auto') {
    generator = available(settings.activeProvider);
  }
  if (!generator) {
    generator = available('nvidia') || available('gemini');
    if (!generator) {
      for (const id of EXTRA_PROVIDER_IDS) {
        const candidate = available(id);
        if (candidate) {
          generator = candidate;
          break;
        }
      }
    }
  }

  let reviewer: ProviderCredential | null = null;
  if (settings.qaProvider === 'same') {
    reviewer = generator;
  } else if (settings.qaProvider === 'auto') {
    reviewer = available('gemini') || generator;
    if (reviewer?.provider === generator?.provider) {
      reviewer = available('nvidia') || generator;
    }
  } else {
    reviewer = available(settings.qaProvider) || generator;
  }

  return { generator, reviewer };
}

export async function callGeminiTextWithModel(
  apiKey: string,
  preferredModel: string,
  parts: any[],
  config: any = {},
): Promise<string> {
  const models = Array.from(new Set([
    sanitizeModelId(preferredModel, PROVIDER_META.gemini.defaultModel),
    ...GEMINI_TEXT_MODELS,
  ].filter(Boolean)));
  let lastError: any = null;
  for (const model of models) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({ model, contents: { parts }, config });
      const text = (response?.candidates?.[0]?.content?.parts || [])
        .map((part: any) => part?.text || '')
        .join('')
        .trim();
      if (text) return text;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('All Gemini text models failed.');
}

export async function callTextProvider(
  cred: ProviderCredential,
  prompt: string,
  options: { systemPrompt?: string; jsonMode?: boolean; temperature?: number } = {},
): Promise<string> {
  if (cred.provider === 'gemini') {
    const config: Record<string, unknown> = {};
    if (options.jsonMode) config.responseMimeType = 'application/json';
    if (typeof options.temperature === 'number') config.temperature = options.temperature;
    return callGeminiTextWithModel(
      cred.apiKey,
      cred.model,
      [{ text: options.systemPrompt ? `${options.systemPrompt}\n\n${prompt}` : prompt }],
      config,
    );
  }
  if (cred.provider === 'nvidia') {
    const response = await fetch('/api/glm-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey: cred.apiKey,
        model: cred.model,
        prompt: options.systemPrompt ? `${options.systemPrompt}\n\n${prompt}` : prompt,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error || `NVIDIA API failed (${response.status})`);
    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new Error('NVIDIA returned an empty response.');
    return text;
  }
  const response = await fetch('/api/provider-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: cred.provider,
      apiKey: cred.apiKey,
      model: cred.model,
      baseUrl: cred.baseUrl,
      prompt,
      systemPrompt: options.systemPrompt,
      jsonMode: options.jsonMode,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `${cred.label} failed (${response.status})`);
  const text = String(data?.text || data?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error(`${cred.label} returned an empty response.`);
  return text;
}

export async function fetchLatestProviderModels(
  provider: AiProviderId,
  apiKey: string,
  baseUrl?: string,
): Promise<{ provider: AiProviderId; baseUrl: string; models: string[]; latestModel: string }> {
  const response = await fetch('/api/provider-models', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, apiKey: cleanKey(apiKey), baseUrl }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `Unable to check latest ${PROVIDER_META[provider].label} models (${response.status})`);
  return data;
}

export async function testProviderConnection(
  provider: AiProviderId,
  apiKey: string,
  model: string,
  baseUrl?: string,
): Promise<string> {
  const response = await fetch('/api/provider-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider,
      apiKey: cleanKey(apiKey),
      model,
      baseUrl,
      prompt: 'Reply with exactly: MT EPS TOPIK OK',
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `Model test failed (${response.status})`);
  return String(data?.text || data?.choices?.[0]?.message?.content || '').trim();
}
