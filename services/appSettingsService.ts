export type ProviderSettings = {
  geminiApiKey: string;
  glmApiKey: string;
  nvidiaModel: string;
  cloudflareAccountId: string;
  cloudflareApiToken: string;
};

export const NVIDIA_API_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const DEFAULT_NVIDIA_MODEL = 'nvidia/nemotron-3-super-120b-a12b';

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
  watermarkLogo: 'global_watermark_logo',
  watermarkSettings: 'global_watermark_settings',
  listeningVoiceSettings: 'listening_voice_settings',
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

function clamp(value: unknown, minimum: number, maximum: number, fallback: number) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback;
}

export function getProviderSettings(): ProviderSettings {
  const storedModel = (localStorage.getItem(STORAGE_KEYS.nvidiaModel) || '').trim();
  return {
    geminiApiKey: (localStorage.getItem(STORAGE_KEYS.geminiApiKey) || '').trim(),
    glmApiKey: (localStorage.getItem(STORAGE_KEYS.glmApiKey) || '').trim(),
    nvidiaModel: /^[A-Za-z0-9._/-]{3,128}$/.test(storedModel) ? storedModel : DEFAULT_NVIDIA_MODEL,
    cloudflareAccountId: (localStorage.getItem(STORAGE_KEYS.cloudflareAccountId) || '').trim(),
    cloudflareApiToken: (localStorage.getItem(STORAGE_KEYS.cloudflareApiToken) || '').trim(),
  };
}

export function saveProviderSettings(settings: ProviderSettings) {
  localStorage.setItem(STORAGE_KEYS.geminiApiKey, settings.geminiApiKey.trim());
  localStorage.setItem(STORAGE_KEYS.glmApiKey, settings.glmApiKey.trim());
  const model = settings.nvidiaModel.trim();
  localStorage.setItem(STORAGE_KEYS.nvidiaModel, /^[A-Za-z0-9._/-]{3,128}$/.test(model) ? model : DEFAULT_NVIDIA_MODEL);
  localStorage.setItem(STORAGE_KEYS.cloudflareAccountId, settings.cloudflareAccountId.trim());
  localStorage.setItem(STORAGE_KEYS.cloudflareApiToken, settings.cloudflareApiToken.trim());
  notifyAppSettingsChanged();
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

export function notifyAppSettingsChanged() {
  window.dispatchEvent(new CustomEvent(APP_SETTINGS_CHANGED_EVENT));
}

export function onAppSettingsChanged(listener: () => void) {
  window.addEventListener(APP_SETTINGS_CHANGED_EVENT, listener);
  return () => window.removeEventListener(APP_SETTINGS_CHANGED_EVENT, listener);
}
