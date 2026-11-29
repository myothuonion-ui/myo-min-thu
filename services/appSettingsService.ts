import {
  AI_PROVIDER_IDS,
  EXTRA_PROVIDER_IDS,
  PROVIDER_META,
  sanitizeModelId,
  sanitizeProviderBaseUrl,
  type ActiveProviderMode,
  type AiProviderId,
  type ExtraProviderConfig,
  type ExtraProviderId,
  type QaProviderMode,
} from '../supabase/functions/_shared/ai-providers';
import { normalizeBrainLevel, type BrainLevel } from '../supabase/functions/_shared/exam-brain';

export type { ActiveProviderMode, AiProviderId, BrainLevel, ExtraProviderConfig, ExtraProviderId, QaProviderMode };

export type ProviderSettings = {
  geminiApiKey: string;
  geminiModel: string;
  glmApiKey: string;
  nvidiaModel: string;
  cloudflareAccountId: string;
  cloudflareApiToken: string;
  activeProvider: ActiveProviderMode;
  qaProvider: QaProviderMode;
  providers: Record<ExtraProviderId, ExtraProviderConfig>;
};

export const NVIDIA_API_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const DEFAULT_NVIDIA_MODEL = 'google/gemma-4-31b-it';
export const DEFAULT_GEMINI_MODEL = PROVIDER_META.gemini.defaultModel;

export type WatermarkSettings = {
  logo: string | null;
  opacity: number;
  scale: number;
  radius: number;
};

export type ListeningVoiceSettings = {
  singleVoice: string;
  manVoice: string;
  womanVoice: string;
  direction: string;
};

const STORAGE_KEYS = {
  geminiApiKey: 'user_gemini_api_key',
  glmApiKey: 'user_glm_api_key',
  nvidiaModel: 'user_nvidia_model',
  cloudflareAccountId: 'user_cf_account_id',
  cloudflareApiToken: 'user_cf_api_token',
  multiProviders: 'user_multi_provider_settings',
  watermarkLogo: 'global_watermark_logo',
  watermarkSettings: 'global_watermark_settings',
  listeningVoiceSettings: 'listening_voice_settings',
  brainLevel: 'eps_brain_level',
} as const;

export const APP_SETTINGS_CHANGED_EVENT = 'topik:settings-updated';

const defaultWatermark = {
  opacity: 0.2,
  scale: 1,
  radius: 50,
};

const defaultListeningVoices: ListeningVoiceSettings = {
  singleVoice: 'Kore',
  manVoice: 'Charon',
  womanVoice: 'Kore',
  direction: 'Clear, natural Korean EPS-TOPIK test voice at a normal pace.',
};

function defaultExtraProviders(): Record<ExtraProviderId, ExtraProviderConfig> {
  return {
    openai: { apiKey: '', model: PROVIDER_META.openai.defaultModel },
    openrouter: { apiKey: '', model: PROVIDER_META.openrouter.defaultModel },
    deepseek: { apiKey: '', model: PROVIDER_META.deepseek.defaultModel },
    groq: { apiKey: '', model: PROVIDER_META.groq.defaultModel },
    anthropic: { apiKey: '', model: PROVIDER_META.anthropic.defaultModel },
    custom: { apiKey: '', model: '', baseUrl: '' },
  };
}

function normalizeActiveProvider(value: unknown): ActiveProviderMode {
  if (value === 'auto') return 'auto';
  return AI_PROVIDER_IDS.includes(value as AiProviderId) ? (value as AiProviderId) : 'auto';
}

function normalizeQaProvider(value: unknown): QaProviderMode {
  if (value === 'same' || value === 'auto') return value;
  return AI_PROVIDER_IDS.includes(value as AiProviderId) ? (value as AiProviderId) : 'same';
}

function readExtendedSettings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.multiProviders) || '{}') as Record<string, any>;
  } catch {
    return {};
  }
}

function clamp(value: unknown, minimum: number, maximum: number, fallback: number) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback;
}

export function getProviderSettings(): ProviderSettings {
  const storedModel = (localStorage.getItem(STORAGE_KEYS.nvidiaModel) || '').trim();
  const extended = readExtendedSettings();
  const baseProviders = defaultExtraProviders();
  for (const id of EXTRA_PROVIDER_IDS) {
    const saved = extended?.providers?.[id];
    if (saved && typeof saved === 'object') {
      baseProviders[id] = {
        apiKey: String(saved.apiKey || '').trim(),
        model: sanitizeModelId(saved.model, baseProviders[id].model),
        ...(id === 'custom' ? { baseUrl: sanitizeProviderBaseUrl(saved.baseUrl) } : {}),
      };
    }
  }
  return {
    geminiApiKey: (localStorage.getItem(STORAGE_KEYS.geminiApiKey) || '').trim(),
    geminiModel: sanitizeModelId(extended?.geminiModel, DEFAULT_GEMINI_MODEL),
    glmApiKey: (localStorage.getItem(STORAGE_KEYS.glmApiKey) || '').trim(),
    nvidiaModel: /^[A-Za-z0-9._/-]{3,128}$/.test(storedModel) ? storedModel : DEFAULT_NVIDIA_MODEL,
    cloudflareAccountId: (localStorage.getItem(STORAGE_KEYS.cloudflareAccountId) || '').trim(),
    cloudflareApiToken: (localStorage.getItem(STORAGE_KEYS.cloudflareApiToken) || '').trim(),
    activeProvider: normalizeActiveProvider(extended?.activeProvider),
    qaProvider: normalizeQaProvider(extended?.qaProvider),
    providers: baseProviders,
  };
}

export function saveProviderSettings(settings: Partial<ProviderSettings> & {
  geminiApiKey: string;
  glmApiKey: string;
  nvidiaModel: string;
  cloudflareAccountId: string;
  cloudflareApiToken: string;
}) {
  const existing = getProviderSettings();
  localStorage.setItem(STORAGE_KEYS.geminiApiKey, settings.geminiApiKey.trim());
  localStorage.setItem(STORAGE_KEYS.glmApiKey, settings.glmApiKey.trim());
  const model = settings.nvidiaModel.trim();
  localStorage.setItem(STORAGE_KEYS.nvidiaModel, /^[A-Za-z0-9._/-]{3,128}$/.test(model) ? model : DEFAULT_NVIDIA_MODEL);
  localStorage.setItem(STORAGE_KEYS.cloudflareAccountId, settings.cloudflareAccountId.trim());
  localStorage.setItem(STORAGE_KEYS.cloudflareApiToken, settings.cloudflareApiToken.trim());

  const mergedProviders = defaultExtraProviders();
  for (const id of EXTRA_PROVIDER_IDS) {
    const incoming = settings.providers?.[id] ?? existing.providers[id];
    mergedProviders[id] = {
      apiKey: String(incoming?.apiKey || '').trim(),
      model: sanitizeModelId(incoming?.model, mergedProviders[id].model),
      ...(id === 'custom' ? { baseUrl: sanitizeProviderBaseUrl(incoming?.baseUrl) } : {}),
    };
  }
  localStorage.setItem(STORAGE_KEYS.multiProviders, JSON.stringify({
    geminiModel: sanitizeModelId(settings.geminiModel ?? existing.geminiModel, DEFAULT_GEMINI_MODEL),
    activeProvider: normalizeActiveProvider(settings.activeProvider ?? existing.activeProvider),
    qaProvider: normalizeQaProvider(settings.qaProvider ?? existing.qaProvider),
    providers: mergedProviders,
  }));
  notifyAppSettingsChanged();
}

export function hasConfiguredTextProvider(settings: ProviderSettings = getProviderSettings()): boolean {
  if (settings.geminiApiKey.trim().length >= 10) return true;
  if (settings.glmApiKey.trim().length >= 10) return true;
  return EXTRA_PROVIDER_IDS.some((id) => {
    const entry = settings.providers[id];
    if (!entry || entry.apiKey.trim().length < 10) return false;
    if (id === 'custom') return Boolean(sanitizeProviderBaseUrl(entry.baseUrl) && sanitizeModelId(entry.model));
    return true;
  });
}

export function buildProviderKeysPayload(settings: ProviderSettings = getProviderSettings()) {
  return {
    geminiApiKey: settings.geminiApiKey,
    geminiModel: settings.geminiModel,
    nvidiaApiKey: settings.glmApiKey,
    nvidiaModel: settings.nvidiaModel,
    activeProvider: settings.activeProvider,
    qaProvider: settings.qaProvider,
    providers: settings.providers,
  };
}

export function getWatermarkSettings(): WatermarkSettings {
  let saved: Record<string, unknown> = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.watermarkSettings) || '{}');
  } catch {
    saved = {};
  }
  return {
    logo: localStorage.getItem(STORAGE_KEYS.watermarkLogo),
    opacity: clamp(saved.opacity, 0.1, 1, defaultWatermark.opacity),
    scale: clamp(saved.scale, 0.5, 2, defaultWatermark.scale),
    radius: clamp(saved.radius, 0, 50, defaultWatermark.radius),
  };
}

export function saveWatermarkSettings(settings: WatermarkSettings) {
  if (settings.logo) localStorage.setItem(STORAGE_KEYS.watermarkLogo, settings.logo);
  else localStorage.removeItem(STORAGE_KEYS.watermarkLogo);
  localStorage.setItem(STORAGE_KEYS.watermarkSettings, JSON.stringify({
    opacity: clamp(settings.opacity, 0.1, 1, defaultWatermark.opacity),
    scale: clamp(settings.scale, 0.5, 2, defaultWatermark.scale),
    radius: clamp(settings.radius, 0, 50, defaultWatermark.radius),
  }));
  notifyAppSettingsChanged();
}

export function getListeningVoiceSettings(): ListeningVoiceSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.listeningVoiceSettings) || '{}');
    return {
      singleVoice: String(saved.singleVoice || defaultListeningVoices.singleVoice),
      manVoice: String(saved.manVoice || defaultListeningVoices.manVoice),
      womanVoice: String(saved.womanVoice || defaultListeningVoices.womanVoice),
      direction: String(saved.direction || defaultListeningVoices.direction).slice(0, 300),
    };
  } catch {
    return { ...defaultListeningVoices };
  }
}

export function saveListeningVoiceSettings(settings: ListeningVoiceSettings) {
  localStorage.setItem(STORAGE_KEYS.listeningVoiceSettings, JSON.stringify({
    singleVoice: settings.singleVoice,
    manVoice: settings.manVoice,
    womanVoice: settings.womanVoice,
    direction: settings.direction.trim().slice(0, 300) || defaultListeningVoices.direction,
  }));
  notifyAppSettingsChanged();
}

export function getBrainLevel(): BrainLevel {
  try {
    return normalizeBrainLevel(localStorage.getItem(STORAGE_KEYS.brainLevel) || 'medium');
  } catch {
    return 'medium';
  }
}

export function setBrainLevel(level: BrainLevel) {
  const next = normalizeBrainLevel(level);
  try {
    localStorage.setItem(STORAGE_KEYS.brainLevel, next);
  } catch {}
  notifyAppSettingsChanged();
  return next;
}

export function notifyAppSettingsChanged() {
  window.dispatchEvent(new CustomEvent(APP_SETTINGS_CHANGED_EVENT));
}

export function onAppSettingsChanged(listener: () => void) {
  window.addEventListener(APP_SETTINGS_CHANGED_EVENT, listener);
  return () => window.removeEventListener(APP_SETTINGS_CHANGED_EVENT, listener);
}
