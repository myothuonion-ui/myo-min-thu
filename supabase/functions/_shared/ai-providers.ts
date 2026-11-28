export const AI_PROVIDER_IDS = [
  'gemini',
  'nvidia',
  'openai',
  'openrouter',
  'deepseek',
  'groq',
  'anthropic',
  'custom',
] as const;

export type AiProviderId = typeof AI_PROVIDER_IDS[number];
export type ActiveProviderMode = 'auto' | AiProviderId;
export type QaProviderMode = 'same' | 'auto' | AiProviderId;

export interface ProviderMeta {
  id: AiProviderId;
  label: string;
  baseUrl: string;
  keyPlaceholder: string;
  defaultModel: string;
  curatedModels: readonly string[];
  supportsLiveModels: boolean;
  requiresKeyForModels: boolean;
}

export const PROVIDER_META: Record<AiProviderId, ProviderMeta> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    keyPlaceholder: 'AIza...',
    defaultModel: 'gemini-3.8-flash',
    curatedModels: [
      'gemini-3.8-flash',
      'gemini-4-argon',
      'gemini-4-hydrogen',
      'gemini-3.7-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-pro-preview',
    ],
    supportsLiveModels: true,
    requiresKeyForModels: true,
  },
  nvidia: {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    keyPlaceholder: 'nvapi-...',
    defaultModel: 'google/gemma-4-31b-it',
    curatedModels: [
      'z-ai/glm-5.2',
      'google/gemma-4-31b-it',
      'nvidia/nemotron-3.5-lightning-30b-a3b',
      'deepseek-ai/deepseek-v4-flash-0731',
      'nvidia/nemotron-3-super-120b-a12b',
      'stepfun-ai/step-3.7-flash',
    ],
    supportsLiveModels: true,
    requiresKeyForModels: false,
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    keyPlaceholder: 'sk-...',
    defaultModel: 'gpt-6.2-sol',
    curatedModels: [
      'gpt-6.2-sol',
      'gpt-6.2-astra',
      'gpt-6.1-terra',
      'gpt-6-luna',
      'chat-latest',
    ],
    supportsLiveModels: true,
    requiresKeyForModels: true,
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyPlaceholder: 'sk-or-...',
    defaultModel: 'google/gemini-3.8-flash',
    curatedModels: [
      'google/gemini-3.8-flash',
      'openai/gpt-6.2-sol',
      'anthropic/claude-sonnet-5-5',
      'deepseek/deepseek-v4-pro',
    ],
    supportsLiveModels: true,
    requiresKeyForModels: false,
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    keyPlaceholder: 'sk-...',
    defaultModel: 'deepseek-flash',
    curatedModels: [
      'deepseek-flash',
      'deepseek-v4-pro',
    ],
    supportsLiveModels: true,
    requiresKeyForModels: true,
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyPlaceholder: 'gsk_...',
    defaultModel: 'qwen/qwen3.8-27b',
    curatedModels: [
      'qwen/qwen3.8-27b',
      'llama-3.3-70b-versatile',
    ],
    supportsLiveModels: true,
    requiresKeyForModels: true,
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude',
    baseUrl: 'https://api.anthropic.com/v1',
    keyPlaceholder: 'sk-ant-...',
    defaultModel: 'claude-sonnet-5-5',
    curatedModels: [
      'claude-sonnet-5-5',
      'claude-opus-5-5',
      'claude-haiku-5-5',
      'claude-fable-5-2',
    ],
    supportsLiveModels: true,
    requiresKeyForModels: true,
  },
  custom: {
    id: 'custom',
    label: 'Custom OpenAI API',
    baseUrl: '',
    keyPlaceholder: 'API key',
    defaultModel: '',
    curatedModels: [],
    supportsLiveModels: true,
    requiresKeyForModels: true,
  },
};

export const EXTRA_PROVIDER_IDS = ['openai', 'openrouter', 'deepseek', 'groq', 'anthropic', 'custom'] as const;
export type ExtraProviderId = typeof EXTRA_PROVIDER_IDS[number];

export interface ExtraProviderConfig {
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export const MODEL_ID_PATTERN = /^[A-Za-z0-9._:/-]{2,140}$/;

const NON_CHAT_MODEL_MARKERS = [
  'embed',
  'rerank',
  'translate',
  'tts',
  'whisper',
  'audio',
  'speech',
  'voice',
  'speaker',
  'safety',
  'guard',
  'moderation',
  'detector',
  'video',
  'sora',
  'dall-e',
  'imagen',
  'veo',
  'streampetr',
  'sparsedrive',
  'bevformer',
  'cosmos-transfer',
  'esm',
  'ising-calibration',
  '/bnr',
  'studiovoice',
  'muse-glimmer',
  'realtime',
  'transcribe',
];

export function sanitizeModelId(value: unknown, fallback = ''): string {
  const cleaned = String(value ?? '').replace(/[^\x20-\x7E]/g, '').trim();
  return MODEL_ID_PATTERN.test(cleaned) ? cleaned : fallback;
}

export function sanitizeProviderBaseUrl(value: unknown): string {
  const raw = String(value ?? '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return '';
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|fe80)/i.test(host)
  ) {
    return '';
  }
  return parsed.toString().replace(/\/+$/, '');
}

export function isChatCapableModelId(model: string): boolean {
  const lower = model.toLowerCase();
  return !NON_CHAT_MODEL_MARKERS.some((marker) => lower.includes(marker));
}

function modelVersionScore(model: string): number[] {
  const matches = model.toLowerCase().match(/\d+(?:\.\d+)?/g) || [];
  const nums = matches.slice(0, 4).map((part) => Number(part));
  while (nums.length < 4) nums.push(0);
  return nums;
}

export function sortLatestModels(provider: AiProviderId, models: string[]): string[] {
  const curated = PROVIDER_META[provider]?.curatedModels || [];
  const curatedIndex = new Map(curated.map((id, idx) => [id, idx]));
  const unique = Array.from(new Set(models.map((item) => item.trim()).filter((id) => MODEL_ID_PATTERN.test(id) && isChatCapableModelId(id))));
  return unique.sort((a, b) => {
    const aCur = curatedIndex.get(a);
    const bCur = curatedIndex.get(b);
    if (aCur !== undefined && bCur !== undefined) return aCur - bCur;
    const va = modelVersionScore(a);
    const vb = modelVersionScore(b);
    for (let i = 0; i < 4; i += 1) {
      if (vb[i] !== va[i]) return vb[i] - va[i];
    }
    if (aCur !== undefined) return -1;
    if (bCur !== undefined) return 1;
    return a.localeCompare(b);
  });
}
