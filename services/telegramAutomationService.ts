import {
  CONTENT_BANK_FUNCTION_URL,
  CONTENT_BANK_PUBLISHABLE_KEY,
  getContentAdminAccessToken,
} from './supabaseAdminAuthService';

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
export type TelegramOutputMode = 'quiz' | 'template' | 'auto';

export interface TelegramSchedule {
  id?: string;
  name: string;
  enabled: boolean;
  timezone: 'Asia/Seoul' | 'Asia/Yangon' | 'UTC';
  localTime: string;
  postTimes: string[];
  postIntervalMinutes: number;
  maxPostsPerRun: number | null;
  daysOfWeek: number[];
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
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

export interface TelegramScheduleRun {
  id: string;
  scheduleId: string;
  status: 'queued' | 'running' | 'completed' | 'partial' | 'failed' | 'skipped';
  trigger: 'schedule' | 'manual';
  requestedCount: number;
  generatedCount: number;
  publishedCount: number;
  duplicateCount: number;
  error?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface TelegramAutomationDashboard {
  configured: {
    telegram: boolean;
    gemini: boolean;
    nvidia: boolean;
    ready: boolean;
  };
  destination: string | null;
  connection: TelegramConnection | null;
  schedules: TelegramSchedule[];
  recentRuns: TelegramScheduleRun[];
  queuedPosts: Array<{
    id: number;
    runId: string;
    chapter: number;
    type: TelegramQuestionType;
    status: string;
    publishAt: string | null;
    outputMode: 'quiz' | 'template';
    questionText: string;
    options: string[];
    error: string | null;
  }>;
}

export interface SaveTelegramConnectionInput {
  name: string;
  botToken: string;
  chatId: string;
  geminiApiKey: string;
  nvidiaApiKey: string;
  nvidiaModel: string;
}

const AUTOMATION_FUNCTION_URL = CONTENT_BANK_FUNCTION_URL.replace(/\/save-draft$/, '/telegram-automation');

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
    enabled: true,
    timezone: 'Asia/Seoul',
    localTime: '20:00',
    postTimes: ['20:00'],
    postIntervalMinutes: 5,
    maxPostsPerRun: null,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    difficulty: 'mixed',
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
  const token = await getContentAdminAccessToken();
  if (!token) throw new Error('Sign in to your account first. Every user keeps a separate Telegram connection.');

  const response = await fetch(AUTOMATION_FUNCTION_URL, {
    method,
    headers: {
      apikey: CONTENT_BANK_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `Telegram automation request failed (${response.status}).`);
  return data as T;
}

export async function getTelegramAutomationDashboard(): Promise<TelegramAutomationDashboard> {
  return callAutomation<TelegramAutomationDashboard>('GET');
}

export async function saveTelegramConnection(input: SaveTelegramConnectionInput): Promise<TelegramAutomationDashboard> {
  const data = await callAutomation<{ dashboard: TelegramAutomationDashboard }>('POST', {
    action: 'save_connection',
    connection: input,
  });
  return data.dashboard;
}

export async function disconnectTelegramConnection(): Promise<void> {
  await callAutomation('POST', { action: 'disconnect_connection' });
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

export async function setTelegramPostDesign(id: number, outputMode: 'quiz' | 'template'): Promise<void> {
  await callAutomation('POST', { action: 'set_item_output_mode', id, outputMode });
}
