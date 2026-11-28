// Keep Create and Telegram generation on the same text-model fallback list.
// Keep 'gemini-3.1-pro-preview' first in the default fallback list after any user-selected model.
export const GEMINI_TEXT_MODELS = [
  'gemini-3.1-pro-preview',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.5-flash-lite',
] as const;

export function sanitizeProviderApiKey(value: unknown): string {
  return String(value ?? '').replace(/[^\x20-\x7E]/g, '').trim().slice(0, 256);
}
