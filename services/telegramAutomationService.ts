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

export interface TelegramSchedule {
  id?: string;
  name: string;
  enabled: boolean;
  timezone: 'Asia/Seoul' | 'Asia/Yangon' | 'UTC';
  localTime: string;
  daysOfWeek: number[];
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  captionStyle: 'mixed' | 'friendly' | 'exam' | 'challenge';
  chapterPlans: TelegramChapterPlan[];
  lastRunAt?: string | null;
  lastRunStatus?: string | null;
  createdAt?: string;
  updatedAt?: string;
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
    ready: boolean;
  };
  destination: string | null;
  schedules: TelegramSchedule[];
  recentRuns: TelegramScheduleRun[];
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

export function createDefaultTelegramSchedule(): TelegramSchedule {
  return {
    name: 'Daily EPS-TOPIK Practice',
    enabled: true,
    timezone: 'Asia/Seoul',
    localTime: '20:00',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    difficulty: 'mixed',
    captionStyle: 'mixed',
    chapterPlans: [createDefaultChapterPlan(1)],
  };
}

async function callAutomation<T>(method: 'GET' | 'POST', body?: Record<string, unknown>): Promise<T> {
  const token = await getContentAdminAccessToken();
  if (!token) throw new Error('Connect an authorized admin account first.');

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
