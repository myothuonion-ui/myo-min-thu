export type NvidiaModelOption = {
  id: string;
  label: string;
  use: string;
};

export const RECOMMENDED_NVIDIA_MODELS: NvidiaModelOption[] = [
  { id: 'z-ai/glm-5.2', label: 'Best quality · Long reasoning', use: 'Flagship long-context reasoning and difficult final generation' },
  { id: 'google/gemma-4-31b-it', label: 'Balanced · Recommended', use: 'Best everyday generation and Korean text work' },
  { id: 'nvidia/nemotron-3.5-lightning-30b-a3b', label: 'Fast draft', use: 'Fast first drafts and short revisions' },
  { id: 'deepseek-ai/deepseek-v4-flash-0731', label: 'Deep reasoning / QA', use: 'Difficult questions and independent checking' },
  { id: 'nvidia/nemotron-3-super-120b-a12b', label: 'Stable fallback', use: 'Reliable fallback for text generation' },
  { id: 'stepfun-ai/step-3.7-flash', label: 'Vision fallback', use: 'Image-aware source analysis when available' },
];

export const KNOWN_VISION_MODELS = new Set([
  'google/gemma-4-31b-it',
  'stepfun-ai/step-3.7-flash',
  'nvidia/nemotron-nano-12b-v2-vl',
  'nvidia/llama-3.1-nemotron-nano-vl-8b-v1',
  'meta/llama-3.2-11b-vision-instruct',
  'meta/llama-3.2-90b-vision-instruct',
  'google/google-paligemma',
]);

export const ADVANCED_NVIDIA_SERVICES: NvidiaModelOption[] = [
  { id: 'nvidia/riva-translate-4b-instruct-v2', label: 'Translation', use: 'Korean/English translation service' },
  { id: 'nvidia/nemotron-3-embed-1b', label: 'Embedding', use: 'Knowledge semantic search' },
  { id: 'nvidia/rerank-qa-mistral-4b', label: 'Reranking', use: 'Reorder search results by relevance' },
  { id: 'nvidia/nemotron-3.5-content-safety', label: 'Safety', use: 'Content-safety classification' },
  { id: 'nvidia/magpie-tts-zeroshot', label: 'TTS experiment', use: 'Not used for Korean production audio' },
];

const nonChatMarkers = [
  'embed', 'rerank', 'translate', 'tts', 'voice', 'speaker', 'safety', 'guard',
  'detector', 'video', 'streampetr', 'sparsedrive', 'bevformer', 'cosmos-transfer',
  'esm', 'ising-calibration', '/bnr', 'studiovoice', 'muse-glimmer',
];

export function isCompatibleChatModel(model: string) {
  const normalized = model.toLowerCase();
  return !nonChatMarkers.some((marker) => normalized.includes(marker));
}

export function groupNvidiaModels(models: string[]) {
  const available = new Set(models);
  // Curated direct-catalog models must remain selectable even when NVIDIA omits
  // them from the discovery endpoint. The Settings test verifies key access.
  const recommended = RECOMMENDED_NVIDIA_MODELS;
  const recommendedIds = new Set(recommended.map((model) => model.id));
  const vision = models.filter((model) => KNOWN_VISION_MODELS.has(model) && !recommendedIds.has(model));
  const visionIds = new Set(vision);
  const chat = models.filter((model) => isCompatibleChatModel(model) && !recommendedIds.has(model) && !visionIds.has(model));
  const advanced = ADVANCED_NVIDIA_SERVICES.filter((model) => available.has(model.id));
  return { recommended, chat, vision, advanced };
}
