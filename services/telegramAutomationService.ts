import {
  CONTENT_BANK_FUNCTION_URL,
  CONTENT_BANK_PUBLISHABLE_KEY,
} from './supabaseAdminAuthService';
import { buildProviderKeysPayload, getProviderSettings } from './appSettingsService';
import { isTelegramBotToken, normalizeTelegramDestination } from '../supabase/functions/_shared/telegram-connection';
import { defaultStudioSettings, type StudioQuestion, type StudioSettings } from '../supabase/functions/_shared/studio-layout';

export const TELEGRAM_QUESTION_TYPES = ['vocab', 'grammar', 'blank', 'reading', 'listening'] as const;
export type TelegramQuestionType = typeof TELEGRAM_QUESTION_TYPES[number];

export type TelegramQuestionCounts = Record<TelegramQuestionType, number>;

export interface TelegramChapterPlan {
  chapter: number;
  mode: 'fixed' | 'smart';
  counts: TelegramQuestionCounts;
  totalCount: number;
  allowedTypes: TelegramQuestionType[];
}

export type TelegramChapterStrategy = 'all' | 'sequential' | 'random';
export type TelegramOutputMode = 'quiz' | 'template' | 'auto' | 'text';

export interface TelegramSchedule {
  id?: string;
  name: string;
  enabled: boolean;
  paused?: boolean;
  includeTextbook?: boolean;
  includeKnowledge?: boolean;
  studioSettings?: StudioSettings;
  timezone: 'Asia/Seoul' | 'Asia/Yangon' | 'UTC';
  localTime: string;
  postTimes: string[];
  postIntervalMinutes: number;
  maxPostsPerRun: number | null;
  daysOfWeek: number[];
  difficulty: 'normal' | 'easy' | 'medium' | 'hard' | 'extra_hard' | 'mixed';
  cardStyle?: 'library' | 'studio';
  captionStyle: 'mixed' | 'friendly' | 'exam' | 'challenge';
  outputMode: TelegramOutputMode;
  chapterStrategy: TelegramChapterStrategy;
  chaptersPerRun: number;
  rotationCursor?: number;
  rotationQuestionOffset?: number;
  chapterPlans: TelegramChapterPlan[];
  lastRunAt?: string | null;
  lastRunStatus?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface TelegramConnection {
  connected: boolean;
  name: string;
  botUsername: string | null;
  destination: string | null;
  channelTitle: string | null;
  geminiReady: boolean;
  nvidiaReady: boolean;
  updatedAt?: string | null;
}

export interface TelegramTestReceipt {
  message: string;
  messageId: number;
  channelTitle: string;
  botUsername: string | null;
  destination: string;
  messageUrl: string;
  sentAt: string;
}

export interface TelegramScheduleRun {
  id: string;
  scheduleId: string;
  status: 'queued' | 'running' | 'completed' | 'partial' | 'failed' | 'skipped';
  trigger: 'schedule' | 'manual' | 'preview';
  requestedCount: number;
  generatedCount: number;
  publishedCount: number;
  duplicateCount: number;
  error?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface TelegramChapterSourceSummary {
  chapter: number;
  titleKo: string;
  titleMm: string;
  textbookPageCount: number;
  knowledgeCount: number;
}

export interface TelegramAutomationDashboard {
  controls?: { paused: boolean; dailyLimit: number; timezone: string; lastPublishAt?: string | null };
  configured: {
    telegram: boolean;
    gemini: boolean;
    nvidia: boolean;
    providerReady?: boolean;
    ready: boolean;
  };
  destination: string | null;
  connection: TelegramConnection | null;
  schedules: TelegramSchedule[];
  chapterSources?: TelegramChapterSourceSummary[];
  recentRuns: TelegramScheduleRun[];
  queuedPosts: Array<{
    id: number;
    runId: string;
    scheduleId?: string;
    sequence?: number;
    chapter: number;
    type: TelegramQuestionType;
    status: string;
    publishAt: string | null;
    outputMode: 'quiz' | 'template' | 'text';
    content?: StudioQuestion;
    studioSettings?: StudioSettings;
    imageCount?: number;
    qaStatus?: string;
    revision?: number;
    questionText: string;
    options: string[];
    error: string | null;
  }>;
}

export interface SaveTelegramConnectionInput {
  name?: string;
  botToken: string;
  chatId: string;
  geminiApiKey?: string;
  nvidiaApiKey?: string;
  nvidiaModel?: string;
}

const AUTOMATION_FUNCTION_URL = CONTENT_BANK_FUNCTION_URL.replace(/\/save-draft$/, '/telegram-automation');
const BOT_STORAGE_KEY = 'eps_telegram_bot_token';
const CHAT_STORAGE_KEY = 'eps_telegram_chat_id';

export function getSavedTelegramBotToken(): string {
  try { return localStorage.getItem(BOT_STORAGE_KEY) || ''; } catch { return ''; }
}
export function getSavedTelegramChatId(): string {
  try { return localStorage.getItem(CHAT_STORAGE_KEY) || ''; } catch { return ''; }
}
export function saveTelegramDestination(chatId: string) {
  try {
    const clean = chatId.trim();
    if (clean) localStorage.setItem(CHAT_STORAGE_KEY, clean);
  } catch {}
}
function connectionChanged() { window.dispatchEvent(new CustomEvent('topik:telegram-connection-changed')); }

function emptyDashboard(): TelegramAutomationDashboard {
  return { configured: { telegram: false, gemini: false, nvidia: false, ready: false }, destination: null, connection: null, schedules: [], recentRuns: [], queuedPosts: [] };
}

export function createDefaultChapterPlan(chapter = 1): TelegramChapterPlan {
  return {
    chapter,
    mode: 'fixed',
    counts: { vocab: 2, grammar: 1, blank: 1, reading: 1, listening: 0 },
    totalCount: 5,
    allowedTypes: [...TELEGRAM_QUESTION_TYPES],
  };
}

export function cloneChapterPlan(plan: TelegramChapterPlan, chapter: number): TelegramChapterPlan {
  return {
    chapter,
    mode: plan.mode,
    counts: { ...plan.counts },
    totalCount: plan.totalCount,
    allowedTypes: [...plan.allowedTypes],
  };
}

export function createDefaultTelegramSchedule(): TelegramSchedule {
  return {
    name: 'Daily EPS-TOPIK Practice',
    enabled: false,
    paused: false,
    includeTextbook: true,
    includeKnowledge: true,
    studioSettings: defaultStudioSettings(),
    timezone: 'Asia/Seoul',
    localTime: '20:00',
    postTimes: ['20:00'],
    postIntervalMinutes: 5,
    maxPostsPerRun: null,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    difficulty: 'mixed',
    cardStyle: 'library',
    captionStyle: 'mixed',
    outputMode: 'auto',
    chapterStrategy: 'sequential',
    chaptersPerRun: 2,
    rotationCursor: 0,
    rotationQuestionOffset: 0,
    chapterPlans: [createDefaultChapterPlan(1)],
  };
}

async function callAutomation<T>(method: 'GET' | 'POST', body?: Record<string, unknown>): Promise<T> {
  const token = getSavedTelegramBotToken();
  const connecting = body?.action === 'save_connection';
  if (!token && !connecting) throw new Error('Connect your Telegram bot and channel first.');
  if (body && ['save_schedule', 'preview_schedule', 'run_now', 'auto_send_now', 'edit_post'].includes(String(body.action))) {
    body = { ...body, providerKeys: buildProviderKeysPayload(getProviderSettings()) };
  }

  const response = await fetch(AUTOMATION_FUNCTION_URL, {
    method,
    headers: {
      apikey: CONTENT_BANK_PUBLISHABLE_KEY,
      ...(token ? { 'x-telegram-bot-token': token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !connecting) { localStorage.removeItem(BOT_STORAGE_KEY); connectionChanged(); }
    throw new Error(data?.error || `Telegram automation request failed (${response.status}).`);
  }
  return data as T;
}

export async function getTelegramAutomationDashboard(): Promise<TelegramAutomationDashboard> {
  if (!getSavedTelegramBotToken()) return emptyDashboard();
  const dashboard = await callAutomation<TelegramAutomationDashboard>('GET');
  const dest = dashboard?.destination || dashboard?.connection?.destination || '';
  if (dest) saveTelegramDestination(dest);
  return dashboard;
}

export async function saveTelegramConnection(input: SaveTelegramConnectionInput): Promise<TelegramAutomationDashboard> {
  const botToken = input.botToken.trim() || getSavedTelegramBotToken();
  if (!isTelegramBotToken(botToken)) throw new Error('Enter the Telegram Bot Token from BotFather.');
  const normalizedChat = input.chatId.trim() ? normalizeTelegramDestination(input.chatId) : '';
  const connection = { ...input, botToken, chatId: normalizedChat };
  const data = await callAutomation<{ dashboard: TelegramAutomationDashboard }>('POST', {
    action: 'save_connection',
    connection,
  });
  localStorage.setItem(BOT_STORAGE_KEY, botToken);
  if (normalizedChat) saveTelegramDestination(normalizedChat);
  else if (data?.dashboard?.destination) saveTelegramDestination(data.dashboard.destination);
  connectionChanged();
  return data.dashboard;
}

export async function disconnectTelegramConnection(): Promise<void> {
  await callAutomation('POST', { action: 'disconnect_connection' });
  localStorage.removeItem(BOT_STORAGE_KEY);
  localStorage.removeItem(CHAT_STORAGE_KEY);
  connectionChanged();
}

export interface DirectTelegramSendInput {
  botToken?: string;
  chatId?: string;
  mode: 'photo' | 'quiz';
  imageBase64?: string;
  caption?: string;
  audioBase64?: string;
  audioFilename?: string;
  questionText?: string;
  passage?: string;
  options?: string[];
  correctOptionIndex?: number;
  explanation?: string;
}

export async function sendDirectTelegramCard(input: DirectTelegramSendInput): Promise<{ ok: boolean; messageId?: string }> {
  const botToken = (input.botToken || getSavedTelegramBotToken()).trim();
  if (!isTelegramBotToken(botToken)) {
    throw new Error('Connect your Telegram Bot in Settings → Telegram first.');
  }
  let chatId = (input.chatId || getSavedTelegramChatId()).trim();
  if (!chatId) {
    const dashboard = await getTelegramAutomationDashboard().catch(() => emptyDashboard());
    chatId = String(dashboard?.destination || dashboard?.connection?.destination || '').trim();
    if (chatId) saveTelegramDestination(chatId);
  }
  if (!chatId) {
    throw new Error('Save your Telegram Channel or Chat ID in Settings → Telegram first.');
  }

  const response = await fetch('/api/telegram-direct', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, botToken, chatId }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.ok === false) {
    throw new Error(data?.error || `Telegram direct send failed (${response.status}).`);
  }
  return { ok: true, messageId: data?.messageId };
}

export async function saveTelegramSchedule(schedule: TelegramSchedule): Promise<TelegramSchedule> {
  const data = await callAutomation<{ schedule: TelegramSchedule }>('POST', { action: 'save_schedule', schedule });
  return data.schedule;
}

export async function deleteTelegramSchedule(id: string): Promise<void> {
  await callAutomation('POST', { action: 'delete_schedule', id });
}

export async function runTelegramScheduleNow(id: string): Promise<TelegramScheduleRun> {
  const data = await callAutomation<{ run: TelegramScheduleRun }>('POST', { action: 'run_now', id });
  return data.run;
}

export async function sendTelegramTest(): Promise<string> {
  const data = await callAutomation<{ message: string }>('POST', { action: 'test_send' });
  return data.message;
}

export async function sendTelegramConnectionTest(text: string): Promise<TelegramTestReceipt> {
  const value = text.trim();
  if (!value || value.length > 1000) throw new Error('Enter a test message from 1 to 1000 characters.');
  return callAutomation<TelegramTestReceipt>('POST', { action: 'test_send', text: value });
}

export async function setTelegramPostDesign(id: number, outputMode: 'quiz' | 'template'): Promise<void> {
  await callAutomation('POST', { action: 'set_item_output_mode', id, outputMode });
}

export async function previewTelegramSchedule(id: string): Promise<TelegramScheduleRun> {
  const data = await callAutomation<{ run: TelegramScheduleRun }>('POST', { action: 'preview_schedule', id });
  return data.run;
}
export async function saveStudioControls(controls: NonNullable<TelegramAutomationDashboard['controls']>): Promise<void> {
  await callAutomation('POST', { action: 'save_controls', controls });
}
export async function pauseStudioSchedule(id: string, paused: boolean): Promise<void> {
  await callAutomation('POST', { action: 'pause_schedule', id, paused });
}
export async function publishStudioRun(id: string, startAt: string, intervalMinutes: number): Promise<void> {
  await callAutomation('POST', { action: 'publish_preview', id, startAt, intervalMinutes });
}
export async function editStudioPost(id: number, revision: number, content: StudioQuestion, studioSettings: StudioSettings, outputMode: 'text' | 'template' | 'quiz'): Promise<void> {
  await callAutomation('POST', { action: 'edit_post', id, revision, content, studioSettings, outputMode });
}
export async function holdStudioPost(id: number): Promise<void> {
  await callAutomation('POST', { action: 'hold_post', id });
}
export async function getTelegramChapterSources(): Promise<TelegramChapterSourceSummary[]> {
  if (!getSavedTelegramBotToken()) return [];
  const data = await callAutomation<{ chapters?: TelegramChapterSourceSummary[] }>('POST', { action: 'chapter_sources' });
  return Array.isArray(data?.chapters) ? data.chapters : [];
}
export async function startGeneratorAutoSend(payload: { id?: string; schedule?: TelegramSchedule }): Promise<{ run: TelegramScheduleRun; schedule?: TelegramSchedule }> {
  try {
    return await callAutomation<{ run: TelegramScheduleRun; schedule?: TelegramSchedule }>('POST', { action: 'auto_send_now', ...payload });
  } catch (error: any) {
    // Fallback for cloud Edge Functions that do not yet expose auto_send_now:
    // save the 0-minute schedule (normalizing difficulty if needed) and trigger run_now.
    if (!/unknown action/i.test(String(error?.message || '')) || !payload.schedule) {
      throw error;
    }
    const compatDifficulty = payload.schedule.difficulty === 'normal'
      ? 'easy'
      : payload.schedule.difficulty === 'extra_hard'
        ? 'hard'
        : payload.schedule.difficulty;
    const saved = await saveTelegramSchedule({
      ...payload.schedule,
      enabled: false,
      difficulty: compatDifficulty,
      postIntervalMinutes: 0,
    });
    if (!saved?.id) throw error;
    const run = await runTelegramScheduleNow(saved.id);
    return { run, schedule: saved };
  }
}

export async function startLibraryRangeAutoSend(params: {
  fromChapter: number;
  toChapter: number;
  counts: TelegramQuestionCounts;
  brainLevel: 'normal' | 'medium' | 'hard' | 'extra_hard';
  includeTextbook: boolean;
  includeKnowledge: boolean;
}): Promise<{ run: TelegramScheduleRun; schedule?: TelegramSchedule }> {
  const start = Math.max(1, Math.min(60, Math.min(params.fromChapter, params.toChapter)));
  const end = Math.max(1, Math.min(60, Math.max(params.fromChapter, params.toChapter)));
  const normalizedCounts: TelegramQuestionCounts = {
    vocab: Math.max(0, Math.round(params.counts.vocab || 0)),
    grammar: Math.max(0, Math.round(params.counts.grammar || 0)),
    blank: Math.max(0, Math.round(params.counts.blank || 0)),
    reading: Math.max(0, Math.round(params.counts.reading || 0)),
    listening: Math.max(0, Math.round(params.counts.listening || 0)),
  };
  const perChapter = TELEGRAM_QUESTION_TYPES.reduce((sum, type) => sum + normalizedCounts[type], 0);
  if (perChapter < 1) throw new Error('Select at least 1 question per chapter.');
  const allowedTypes = TELEGRAM_QUESTION_TYPES.filter((type) => normalizedCounts[type] > 0);
  const chapterPlans: TelegramChapterPlan[] = [];
  for (let ch = start; ch <= end; ch += 1) {
    chapterPlans.push({
      chapter: ch,
      mode: 'fixed',
      counts: { ...normalizedCounts },
      totalCount: perChapter,
      allowedTypes,
    });
  }
  const hasListening = normalizedCounts.listening > 0;
  const schedule: TelegramSchedule = {
    ...createDefaultTelegramSchedule(),
    name: start === end
      ? `Library Auto-Send · Ch ${start}`
      : `Library Auto-Send · Ch ${start}–${end}`,
    includeTextbook: params.includeTextbook,
    includeKnowledge: params.includeKnowledge,
    postIntervalMinutes: 0,
    difficulty: params.brainLevel,
    cardStyle: 'library',
    outputMode: hasListening ? 'auto' : 'template',
    chapterStrategy: 'all',
    chaptersPerRun: chapterPlans.length,
    chapterPlans,
  };
  return startGeneratorAutoSend({ schedule });
}

export async function startLibraryQuickAutoSend(params: {
  chapter: number;
  skill: TelegramQuestionType;
  brainLevel: 'normal' | 'medium' | 'hard' | 'extra_hard';
  includeTextbook: boolean;
  includeKnowledge: boolean;
}): Promise<{ run: TelegramScheduleRun; schedule?: TelegramSchedule }> {
  const counts: TelegramQuestionCounts = { vocab: 0, grammar: 0, blank: 0, reading: 0, listening: 0 };
  counts[params.skill] = 1;
  const schedule: TelegramSchedule = {
    ...createDefaultTelegramSchedule(),
    name: `Library Quick · Ch ${params.chapter} ${params.skill}`,
    includeTextbook: params.includeTextbook,
    includeKnowledge: params.includeKnowledge,
    postIntervalMinutes: 0,
    difficulty: params.brainLevel,
    cardStyle: 'library',
    outputMode: params.skill === 'listening' ? 'quiz' : 'template',
    chapterStrategy: 'all',
    chaptersPerRun: 1,
    chapterPlans: [
      {
        chapter: params.chapter,
        mode: 'fixed',
        counts,
        totalCount: 1,
        allowedTypes: [params.skill],
      },
    ],
  };
  return startGeneratorAutoSend({ schedule });
}

