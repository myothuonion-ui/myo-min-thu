/** Shared input rules; Telegram connection never depends on Content Bank login. */
export class TelegramConnectionError extends Error {}
export function isTelegramBotToken(value: string) {
  return /^\d{5,15}:[A-Za-z0-9_-]{20,120}$/.test(value);
}

export function normalizeTelegramDestination(value: unknown): string {
  const input = String(value ?? '').trim();
  if (/^-100\d{5,20}$/.test(input)) return input;
  if (/^@[A-Za-z][A-Za-z0-9_]{4,31}$/.test(input)) return input;
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`); }
  catch { throw new TelegramConnectionError('Enter a Telegram channel link, @username or -100… channel ID.'); }
  if (!['http:','https:'].includes(url.protocol) || !['t.me','telegram.me','www.t.me','www.telegram.me'].includes(url.hostname.toLowerCase()) || url.username || url.password || url.port) {
    throw new TelegramConnectionError('Enter a Telegram channel link, @username or -100… channel ID.');
  }
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] === 'c' && /^\d{5,20}$/.test(parts[1] || '') && (parts.length === 2 || (parts.length === 3 && /^\d+$/.test(parts[2])))) return `-100${parts[1]}`;
  if (parts[0] === 's') parts.shift();
  if (/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(parts[0] || '') && (parts.length === 1 || (parts.length === 2 && /^\d+$/.test(parts[1])))) return `@${parts[0]}`;
  if (parts[0]?.startsWith('+') || parts[0] === 'joinchat') throw new TelegramConnectionError('For a private invite link, use the channel’s -100… ID or a t.me/c/… message link.');
  throw new TelegramConnectionError('Enter a Telegram channel link, @username or -100… channel ID.');
}

export async function telegramTokenHash(token: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  return Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('');
}
