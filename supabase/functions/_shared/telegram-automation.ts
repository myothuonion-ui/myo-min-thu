import { renderQuestionCardPng, renderQuestionCardSvg, renderStudioCardPngs } from './telegram-card.ts';
import { normalizeStudioSettings, renderStudioPages, studioTextParts, type StudioSettings } from './studio-layout.ts';
import { isTelegramBotToken, normalizeTelegramDestination, telegramTokenHash, TelegramConnectionError } from './telegram-connection.ts';
import { GEMINI_TEXT_MODELS, sanitizeProviderApiKey } from './gemini-models.ts';
import {
  STATIC_EXAM_SYSTEM_PREFIX,
  buildAutoRepairPrompt,
  buildDeterministicDigest,
  buildUnifiedBatchPrompt,
  computeSimpleSourceHash,
  normalizeBrainLevel,
  normalizedTemperatureFor,
  sliceDigestForSkills,
  validateExamQuestionCode,
  type ChapterDigest,
} from './exam-brain.ts';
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
} from './ai-providers.ts';

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') || '').replace(/\/$/, '');
const LEGACY_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

function getAdminKey(): string {
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS') || '';
  if (raw) {
    try {
      const keys = JSON.parse(raw) as Record<string, string>;
      return keys.generator_backend || keys.default || Object.values(keys)[0] || LEGACY_SERVICE_ROLE_KEY;
    } catch {}
  }
  return LEGACY_SERVICE_ROLE_KEY;
}

const ADMIN_KEY = getAdminKey();
const QUESTION_TYPES = ['vocab', 'grammar', 'blank', 'reading', 'listening'] as const;
type QuestionType = typeof QUESTION_TYPES[number];
type CountMap = Record<QuestionType, number>;

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-telegram-bot-token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function cleanText(value: unknown, max = 10_000) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function clampInt(value: unknown, min: number, max: number) {
  const number = Number(value);
  return Number.isInteger(number) ? Math.min(max, Math.max(min, number)) : min;
}

function adminHeaders(extra: Record<string, string> = {}) {
  const headers: Record<string, string> = {
    apikey: ADMIN_KEY,
    'Content-Type': 'application/json',
    ...extra,
  };
  if (ADMIN_KEY && !ADMIN_KEY.startsWith('sb_')) headers.Authorization = `Bearer ${ADMIN_KEY}`;
  return headers;
}

export async function adminRest(path: string, init: RequestInit = {}) {
  if (!SUPABASE_URL || !ADMIN_KEY) throw new Error('Supabase admin environment is unavailable.');
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { ...adminHeaders(), ...(init.headers || {}) },
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`Database request failed (${response.status}): ${raw.slice(0, 800)}`);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return raw; }
}

async function allProgressRows(path: string) {
  const rows: any[] = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await adminRest(`${path}&limit=1000&offset=${offset}`);
    if (!Array.isArray(page)) break;
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

export async function requireUser(req: Request): Promise<{ id: string; email: string } | Response> {
  const botToken = (req.headers.get('x-telegram-bot-token') || '').trim();
  if (botToken) {
    if (!isTelegramBotToken(botToken)) return json({ error: 'Reconnect your Telegram bot and channel.' }, 401);
    const hash = await telegramTokenHash(botToken);
    const owners = await adminRest(`telegram_automation_owners?select=owner_id,bot_id&token_hash=eq.${hash}&limit=1`);
    const owner = Array.isArray(owners) ? owners[0] : null;
    if (!owner?.owner_id) return json({ error: 'Your bot connection has expired. Reconnect with the current BotFather token.' }, 401);
    return { id: owner.owner_id, email: `bot-${owner.bot_id}` };
  }
  // Compatibility for installed older clients; new clients never use bank login.
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token || !SUPABASE_URL || !ADMIN_KEY) return json({ error: 'Connect your Telegram bot and channel first.' }, 401);
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: ADMIN_KEY, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return json({ error: 'Your sign-in has expired. Sign in again.' }, 401);
  const user = await response.json().catch(() => null);
  const id = cleanText(user?.id, 64).toLowerCase();
  const email = cleanText(user?.email, 320).toLowerCase();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Sign in to your account first.' }, 401);
  return { id, email: email || id };
}

export async function requireSchedulerSecret(req: Request): Promise<Response | null> {
  const supplied = req.headers.get('x-scheduler-secret') || '';
  const rows = await adminRest('automation_private_config?select=secret_value&key=eq.telegram_scheduler_secret&limit=1');
  const expected = Array.isArray(rows) ? cleanText(rows[0]?.secret_value, 256) : '';
  if (!supplied || !expected || supplied.length !== expected.length) return json({ error: 'Scheduler authentication failed.' }, 401);
  let different = 0;
  for (let index = 0; index < supplied.length; index += 1) different |= supplied.charCodeAt(index) ^ expected.charCodeAt(index);
  return different === 0 ? null : json({ error: 'Scheduler authentication failed.' }, 401);
}

export interface ChapterPlan {
  chapter: number;
  mode: 'fixed' | 'smart';
  counts: CountMap;
  totalCount: number;
  allowedTypes: QuestionType[];
}

export interface ScheduleRecord {
  id: string;
  owner_id: string;
  owner_email: string;
  name: string;
  enabled: boolean;
  paused?: boolean;
  studio_settings?: StudioSettings;
  include_textbook?: boolean;
  include_knowledge?: boolean;
  timezone: 'Asia/Seoul' | 'Asia/Yangon' | 'UTC';
  local_time: string;
  post_times: string[];
  post_interval_minutes: number;
  max_posts_per_run: number | null;
  days_of_week: number[];
  difficulty: 'normal' | 'easy' | 'medium' | 'hard' | 'mixed';
  card_style?: 'library' | 'studio';
  caption_style: 'mixed' | 'friendly' | 'exam' | 'challenge';
  output_mode: 'quiz' | 'template' | 'auto' | 'text';
  chapter_strategy: 'all' | 'sequential' | 'random';
  chapters_per_run: number;
  rotation_cursor: number;
  rotation_question_offset: number;
  chapter_plans: ChapterPlan[];
  last_run_at?: string | null;
  last_run_status?: string | null;
  created_at?: string;
  updated_at?: string;
}

function emptyCounts(): CountMap {
  return { vocab: 0, grammar: 0, blank: 0, reading: 0, listening: 0 };
}

export function normalizeScheduleInput(input: any, owner: { id: string; email: string }): Omit<ScheduleRecord, 'id'> & { id?: string } {
  const name = cleanText(input?.name, 80);
  if (!name) throw new Error('Schedule name is required.');
  const timezone = ['Asia/Seoul', 'Asia/Yangon', 'UTC'].includes(input?.timezone) ? input.timezone : 'Asia/Seoul';
  const rawTimes = Array.isArray(input?.postTimes) && input.postTimes.length ? input.postTimes : [input?.localTime];
  const postTimes = [...new Set(rawTimes.map((value: unknown) => String(value || '').slice(0, 5)))]
    .filter((value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value))
    .sort();
  if (!postTimes.length) throw new Error('Choose at least one valid daily start time.');
  if (postTimes.length > 96) throw new Error('Choose no more than 96 daily start times.');
  const localTime = postTimes[0];
  const days = [...new Set((Array.isArray(input?.daysOfWeek) ? input.daysOfWeek : []).map(Number))]
    .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    .sort((a, b) => a - b);
  if (!days.length) throw new Error('Choose at least one schedule day.');

  const rawPlans = Array.isArray(input?.chapterPlans) ? input.chapterPlans : [];
  if (!rawPlans.length || rawPlans.length > 60) throw new Error('Choose between 1 and 60 chapter plans.');
  const seen = new Set<number>();
  const chapterPlans: ChapterPlan[] = rawPlans.map((raw: any) => {
    const chapter = clampInt(raw?.chapter, 1, 60);
    if (seen.has(chapter)) throw new Error(`Chapter ${chapter} is selected more than once.`);
    seen.add(chapter);
    const mode = raw?.mode === 'smart' ? 'smart' : 'fixed';
    const counts = emptyCounts();
    for (const type of QUESTION_TYPES) counts[type] = clampInt(raw?.counts?.[type], 0, 100);
    const allowedTypes = [...new Set((Array.isArray(raw?.allowedTypes) ? raw.allowedTypes : QUESTION_TYPES)
      .filter((type: unknown): type is QuestionType => QUESTION_TYPES.includes(type as QuestionType)))];
    const totalCount = clampInt(raw?.totalCount, 1, 100);
    const count = mode === 'smart' ? totalCount : QUESTION_TYPES.reduce((sum, type) => sum + counts[type], 0);
    if (mode === 'smart' && !allowedTypes.length) throw new Error(`Chapter ${chapter} needs at least one Smart question type.`);
    if (count < 1) throw new Error(`Chapter ${chapter} needs at least one question.`);
    return { chapter, mode, counts, totalCount, allowedTypes };
  });
  const outputMode = ['quiz', 'template', 'auto', 'text'].includes(input?.outputMode) ? input.outputMode : 'text';
  if (!input?.studioSettings && outputMode === 'template' && chapterPlans.some((plan) =>
    plan.mode === 'fixed' ? plan.counts.listening > 0 : plan.allowedTypes.includes('listening'))) {
    throw new Error('Listening needs an audio quiz. Choose Auto or Telegram quiz for schedules with listening questions.');
  }

  const includeTextbook = input?.includeTextbook !== false;
  const includeKnowledge = input?.includeKnowledge !== false;
  if (!includeTextbook && !includeKnowledge) {
    throw new Error('Select Official textbook, Verified knowledge, or both.');
  }
  const id = /^[0-9a-f-]{36}$/i.test(String(input?.id || '')) ? String(input.id) : undefined;
  return {
    ...(id ? { id } : {}),
    owner_id: owner.id,
    owner_email: owner.email,
    name,
    enabled: input?.enabled !== false,
    paused: input?.paused === true,
    include_textbook: includeTextbook,
    include_knowledge: includeKnowledge,
    ...(input?.studioSettings ? { studio_settings: normalizeStudioSettings(input.studioSettings) } : {}),
    timezone,
    local_time: localTime,
    post_times: postTimes,
    post_interval_minutes: clampInt(input?.postIntervalMinutes, 0, 1440),
    max_posts_per_run: input?.maxPostsPerRun == null ? null : clampInt(input.maxPostsPerRun, 1, 10_000),
    days_of_week: days,
    difficulty: ['normal', 'easy', 'medium', 'hard', 'mixed'].includes(input?.difficulty) ? input.difficulty : 'mixed',
    card_style: input?.cardStyle === 'studio' ? 'studio' : 'library',
    caption_style: ['mixed', 'friendly', 'exam', 'challenge'].includes(input?.captionStyle) ? input.captionStyle : 'mixed',
    output_mode: outputMode,
    chapter_strategy: ['all', 'sequential', 'random'].includes(input?.chapterStrategy) ? input.chapterStrategy : 'sequential',
    chapters_per_run: clampInt(input?.chaptersPerRun, 1, 60),
    rotation_cursor: clampInt(input?.rotationCursor, 0, 59),
    rotation_question_offset: clampInt(input?.rotationQuestionOffset, 0, 10_000),
    chapter_plans: chapterPlans,
  };
}

export function scheduleToClient(row: ScheduleRecord) {
  return {
    id: row.id,
    name: row.name,
    enabled: row.enabled,
    paused: row.paused === true,
    includeTextbook: row.include_textbook !== false,
    includeKnowledge: row.include_knowledge !== false,
    studioSettings: row.studio_settings?.version === 1 ? normalizeStudioSettings(row.studio_settings) : undefined,
    timezone: row.timezone,
    localTime: String(row.local_time || '').slice(0, 5),
    postTimes: (Array.isArray(row.post_times) && row.post_times.length ? row.post_times : [row.local_time]).map((value) => String(value || '').slice(0, 5)),
    postIntervalMinutes: Number(row.post_interval_minutes || 0),
    maxPostsPerRun: row.max_posts_per_run == null ? null : Number(row.max_posts_per_run),
    daysOfWeek: row.days_of_week || [],
    difficulty: row.difficulty,
    cardStyle: row.card_style === 'studio' ? 'studio' : 'library',
    captionStyle: row.caption_style,
    outputMode: row.output_mode || 'quiz',
    chapterStrategy: row.chapter_strategy || 'sequential',
    chaptersPerRun: Number(row.chapters_per_run || 1),
    rotationCursor: Number(row.rotation_cursor || 0),
    rotationQuestionOffset: Number(row.rotation_question_offset || 0),
    chapterPlans: row.chapter_plans || [],
    lastRunAt: row.last_run_at || null,
    lastRunStatus: row.last_run_status || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function runToClient(row: any) {
  return {
    id: row.id,
    scheduleId: row.schedule_id,
    status: row.status,
    trigger: row.trigger,
    requestedCount: Number(row.requested_count || 0),
    generatedCount: Number(row.generated_count || 0),
    publishedCount: Number(row.published_count || 0),
    duplicateCount: Number(row.duplicate_count || 0),
    failedCount: Number(row.failed_count || 0),
    error: row.error || null,
    createdAt: row.created_at,
    completedAt: row.completed_at || null,
  };
}

export function requestedCount(schedule: ScheduleRecord, plans: ChapterPlan[] = schedule.chapter_plans) {
  return plans.reduce((total, plan) => total + (plan.mode === 'smart'
    ? plan.totalCount
    : QUESTION_TYPES.reduce((sum, type) => sum + Number(plan.counts[type] || 0), 0)), 0);
}

function formatLocalParts(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date).reduce((result: Record<string, string>, part) => {
    if (part.type !== 'literal') result[part.type] = part.value;
    return result;
  }, {});
  const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    day: dayMap[parts.weekday],
    time: `${parts.hour}:${parts.minute}`,
    date: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

export function scheduledRunKey(schedule: ScheduleRecord, now = new Date()) {
  const expectedTimes = (Array.isArray(schedule.post_times) && schedule.post_times.length ? schedule.post_times : [schedule.local_time])
    .map((value) => String(value || '').slice(0, 5));
  if (!schedule.enabled) return null;
  // Cron may start a few minutes late. The unique (schedule_id, run_key)
  // constraint makes repeated minute checks safe.
  for (let delay = 0; delay <= 4; delay += 1) {
    const local = formatLocalParts(new Date(now.getTime() - delay * 60_000), schedule.timezone);
    if (expectedTimes.includes(local.time) && schedule.days_of_week.includes(local.day)) {
      return `${local.date}T${local.time}@${schedule.timezone}`;
    }
  }
  return null;
}

export function upcomingRuns(schedule: ScheduleRecord, now = new Date()) {
  if (!schedule.enabled) return [];
  const times = (Array.isArray(schedule.post_times) && schedule.post_times.length ? schedule.post_times : [schedule.local_time])
    .map((value) => String(value || '').slice(0, 5));
  const runs = new Map<string, Date>();
  // Pre-generate up to one hour early so the first post can go out at its
  // planned time. Four minutes of lookback tolerate a late cron tick.
  for (let minutes = -4; minutes <= 60; minutes += 1) {
    const start = new Date(Math.floor(now.getTime() / 60_000) * 60_000 + minutes * 60_000);
    const local = formatLocalParts(start, schedule.timezone);
    if (times.includes(local.time) && schedule.days_of_week.includes(local.day)) {
      runs.set(`${local.date}T${local.time}@${schedule.timezone}`, start);
    }
  }
  return [...runs].map(([runKey, startAt]) => ({ runKey, startAt: startAt.toISOString() }));
}

export interface ConnectionRecord {
  owner_id: string;
  name: string;
  bot_username?: string | null;
  destination_label?: string | null;
  channel_title?: string | null;
  gemini_ready: boolean;
  nvidia_ready: boolean;
  provider_ready?: boolean;
  updated_at?: string | null;
}

export interface AutomationConfiguration {
  telegramToken: string;
  telegramChatId: string;
  geminiKey: string;
  geminiModel: string;
  nvidiaKey: string;
  nvidiaModel: string;
  activeProvider: ActiveProviderMode;
  qaProvider: QaProviderMode;
  providers: Record<ExtraProviderId, ExtraProviderConfig>;
  telegram: boolean;
  gemini: boolean;
  nvidia: boolean;
  ready: boolean;
}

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

function normalizeExtraProviders(raw: any, existing?: Record<ExtraProviderId, ExtraProviderConfig>) {
  const next = defaultExtraProviders();
  for (const id of EXTRA_PROVIDER_IDS) {
    const incoming = raw?.[id];
    const prev = existing?.[id];
    const apiKey = sanitizeProviderApiKey(incoming?.apiKey) || sanitizeProviderApiKey(prev?.apiKey);
    const model = sanitizeModelId(incoming?.model, prev?.model || next[id].model);
    next[id] = {
      apiKey,
      model,
      ...(id === 'custom' ? { baseUrl: sanitizeProviderBaseUrl(incoming?.baseUrl) || prev?.baseUrl || '' } : {}),
    };
  }
  return next;
}

function hasAnyConfiguredTextProvider(config: {
  geminiKey: string;
  nvidiaKey: string;
  activeProvider: ActiveProviderMode;
  providers: Record<ExtraProviderId, ExtraProviderConfig>;
}): boolean {
  const hasGemini = config.geminiKey.length >= 20;
  const hasNvidia = config.nvidiaKey.length >= 20;
  const hasExtra = (id: ExtraProviderId) => {
    const entry = config.providers[id];
    if (!entry || entry.apiKey.length < 10 || !sanitizeModelId(entry.model)) return false;
    return id === 'custom' ? Boolean(sanitizeProviderBaseUrl(entry.baseUrl)) : true;
  };
  if (config.activeProvider === 'gemini') return hasGemini;
  if (config.activeProvider === 'nvidia') return hasNvidia;
  if (config.activeProvider !== 'auto') return hasExtra(config.activeProvider as ExtraProviderId);
  return hasGemini || hasNvidia || EXTRA_PROVIDER_IDS.some(hasExtra);
}

export async function getUserConnection(ownerId: string): Promise<ConnectionRecord | null> {
  const rows = await adminRest(`telegram_user_connections?select=owner_id,name,bot_username,destination_label,channel_title,gemini_ready,nvidia_ready,provider_ready,updated_at&owner_id=eq.${ownerId}&limit=1`);
  return Array.isArray(rows) ? rows[0] || null : null;
}

async function getUserConnectionSecret(ownerId: string): Promise<Record<string, any> | null> {
  const payload = await adminRest('rpc/telegram_get_user_connection_secret', {
    method: 'POST',
    body: JSON.stringify({ p_owner_id: ownerId }),
  });
  if (!payload || typeof payload !== 'string') return null;
  try {
    const parsed = JSON.parse(payload);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export async function automationConfiguration(ownerId: string): Promise<AutomationConfiguration> {
  const secret = await getUserConnectionSecret(ownerId);
  const telegramToken = cleanText(secret?.telegramToken, 256);
  const telegramChatId = cleanText(secret?.telegramChatId, 128);
  const geminiKey = sanitizeProviderApiKey(secret?.geminiKey);
  const geminiModel = sanitizeModelId(secret?.geminiModel, PROVIDER_META.gemini.defaultModel);
  const nvidiaKey = sanitizeProviderApiKey(secret?.nvidiaKey);
  const nvidiaModel = cleanText(secret?.nvidiaModel, 128) || 'google/gemma-4-31b-it';
  const activeProvider: ActiveProviderMode = secret?.activeProvider === 'auto' || AI_PROVIDER_IDS.includes(secret?.activeProvider)
    ? secret.activeProvider
    : 'auto';
  const qaProvider: QaProviderMode = secret?.qaProvider === 'same' || secret?.qaProvider === 'auto' || AI_PROVIDER_IDS.includes(secret?.qaProvider)
    ? secret.qaProvider
    : 'same';
  const providers = normalizeExtraProviders(secret?.providers);
  const hasProvider = hasAnyConfiguredTextProvider({ geminiKey, nvidiaKey, activeProvider, providers });
  return {
    telegramToken,
    telegramChatId,
    geminiKey,
    geminiModel,
    nvidiaKey,
    nvidiaModel,
    activeProvider,
    qaProvider,
    providers,
    telegram: Boolean(telegramToken && telegramChatId),
    gemini: geminiKey.length >= 20,
    nvidia: nvidiaKey.length >= 20,
    ready: Boolean(telegramToken && telegramChatId && hasProvider),
  };
}

export async function connectTelegramBot(input: any, previousOwnerId?: string) {
  const previous = previousOwnerId ? await automationConfiguration(previousOwnerId) : null;
  const telegramToken = cleanText(input?.botToken, 256) || previous?.telegramToken || '';
  if (!isTelegramBotToken(telegramToken)) throw new TelegramConnectionError('Enter the Telegram Bot Token from BotFather.');
  const telegramChatId = normalizeTelegramDestination(input?.chatId || previous?.telegramChatId);
  const { bot, chat } = await verifyTelegramChannel(telegramToken, telegramChatId);
  const owners = await adminRest(`telegram_automation_owners?select=owner_id&bot_id=eq.${bot.id}&limit=1`);
  const owner = Array.isArray(owners) ? owners[0]?.owner_id : null;
  const existing = owner ? await automationConfiguration(owner) : previous;
  const geminiKey = sanitizeProviderApiKey(input?.geminiApiKey) || existing?.geminiKey || '';
  const geminiModel = sanitizeModelId(input?.geminiModel, existing?.geminiModel || PROVIDER_META.gemini.defaultModel);
  const nvidiaKey = sanitizeProviderApiKey(input?.nvidiaApiKey) || existing?.nvidiaKey || '';
  const nvidiaModel = cleanText(input?.nvidiaModel,128) || existing?.nvidiaModel || 'google/gemma-4-31b-it';
  const activeProvider: ActiveProviderMode = input?.activeProvider === 'auto' || AI_PROVIDER_IDS.includes(input?.activeProvider)
    ? input.activeProvider
    : (existing?.activeProvider || 'auto');
  const qaProvider: QaProviderMode = input?.qaProvider === 'same' || input?.qaProvider === 'auto' || AI_PROVIDER_IDS.includes(input?.qaProvider)
    ? input.qaProvider
    : (existing?.qaProvider || 'same');
  const providers = normalizeExtraProviders(input?.providers, existing?.providers);
  const providerReady = hasAnyConfiguredTextProvider({ geminiKey, nvidiaKey, activeProvider, providers });
  const ownerId = await adminRest('rpc/telegram_connect_bot', { method:'POST',body:JSON.stringify({
    p_bot_id:bot.id,p_token_hash:await telegramTokenHash(telegramToken),
    p_secret_payload:JSON.stringify({version:4,telegramToken,telegramChatId:String(chat.id),geminiKey,geminiModel,nvidiaKey,nvidiaModel,activeProvider,qaProvider,providers}),
    p_bot_username:bot.username ? `@${cleanText(bot.username,64)}` : null,
    p_destination_label:chat.username ? `@${cleanText(chat.username,64)}` : String(chat.id),
    p_channel_title:cleanText(chat.title || chat.username,160),p_legacy_owner_id:previousOwnerId || null,
  }) });
  if (typeof ownerId !== 'string' || !/^[0-9a-f-]{36}$/i.test(ownerId)) throw new Error('Unable to save the Telegram connection.');
  if (providerReady) {
    await adminRest(`telegram_user_connections?owner_id=eq.${ownerId}`, { method: 'PATCH', body: JSON.stringify({ provider_ready: true }) }).catch(() => null);
  }
  return ownerId;
}

async function verifyTelegramChannel(telegramToken: string, telegramChatId: string) {
  let bot: any, chat: any, membership: any;
  try {
    bot = await telegramApi('getMe', telegramToken, {});
    if (!bot?.is_bot || !Number.isSafeInteger(bot.id)) throw new Error('This token did not identify a Telegram bot.');
    chat = await telegramApi('getChat', telegramToken, { chat_id: telegramChatId });
    if (chat?.type !== 'channel' || !Number.isSafeInteger(chat.id) || chat.id >= 0) throw new Error('Choose a Telegram Channel, not a personal chat or group.');
    membership = await telegramApi('getChatMember', telegramToken, { chat_id: chat.id, user_id: bot.id });
  } catch (error: any) { throw new TelegramConnectionError(error?.message || 'Unable to check the bot and channel.'); }
  if (!['administrator','creator'].includes(membership?.status) || membership?.can_post_messages === false) {
    throw new TelegramConnectionError('Add this bot as a channel admin with permission to post, then connect again.');
  }
  return { bot, chat };
}

export async function syncUserAutomationKeys(ownerId: string, input: any) {
  const existing = await automationConfiguration(ownerId);
  if (!existing.telegram) throw new Error('Connect your Telegram bot and channel first.');
  const geminiKey=sanitizeProviderApiKey(input?.geminiApiKey) || existing.geminiKey;
  const geminiModel=sanitizeModelId(input?.geminiModel, existing.geminiModel);
  const nvidiaKey=sanitizeProviderApiKey(input?.nvidiaApiKey) || existing.nvidiaKey;
  const nvidiaModel=cleanText(input?.nvidiaModel,128) || existing.nvidiaModel;
  if (!/^[\w./-]{3,128}$/.test(nvidiaModel)) throw new Error('Choose a valid NVIDIA model in API Keys.');
  const activeProvider: ActiveProviderMode = input?.activeProvider === 'auto' || AI_PROVIDER_IDS.includes(input?.activeProvider)
    ? input.activeProvider
    : existing.activeProvider;
  const qaProvider: QaProviderMode = input?.qaProvider === 'same' || input?.qaProvider === 'auto' || AI_PROVIDER_IDS.includes(input?.qaProvider)
    ? input.qaProvider
    : existing.qaProvider;
  const providers = normalizeExtraProviders(input?.providers, existing.providers);
  const unchanged =
    geminiKey === existing.geminiKey &&
    geminiModel === existing.geminiModel &&
    nvidiaKey === existing.nvidiaKey &&
    nvidiaModel === existing.nvidiaModel &&
    activeProvider === existing.activeProvider &&
    qaProvider === existing.qaProvider &&
    JSON.stringify(providers) === JSON.stringify(existing.providers);
  if (unchanged) return;
  const providerReady = hasAnyConfiguredTextProvider({ geminiKey, nvidiaKey, activeProvider, providers });
  const connection=await getUserConnection(ownerId);
  await adminRest('rpc/telegram_store_user_connection',{method:'POST',body:JSON.stringify({
    p_owner_id:ownerId,p_secret_payload:JSON.stringify({...existing,version:4,geminiKey,geminiModel,nvidiaKey,nvidiaModel,activeProvider,qaProvider,providers}),
    p_name:connection?.name,p_bot_username:connection?.bot_username,
    p_destination_label:connection?.destination_label,p_channel_title:connection?.channel_title,
  })});
  await adminRest(`telegram_user_connections?owner_id=eq.${ownerId}`,{method:'PATCH',body:JSON.stringify({nvidia_ready:nvidiaKey.length>=20,provider_ready:providerReady})});
}

export async function deleteUserAutomationConnection(ownerId: string) {
  await adminRest(`telegram_automation_owners?owner_id=eq.${ownerId}`, { method:'PATCH',body:JSON.stringify({token_hash:null}) });
  await adminRest('rpc/telegram_delete_user_connection', {
    method: 'POST',
    body: JSON.stringify({ p_owner_id: ownerId }),
  });
}

export function safeDestination(chatId: string) {
  if (!chatId) return null;
  if (chatId.startsWith('@')) return chatId;
  return chatId.length > 5 ? `••••${chatId.slice(-4)}` : 'configured chat';
}

interface GeneratedQuestion {
  type: QuestionType;
  title: string;
  passage?: string;
  question_text: string;
  options: Array<{ id: number; text: string }>;
  correct_option: number;
  correct_answer: string;
  explanation_mm: string;
  transcript_kr?: string;
  speaker_mode?: 'single' | 'double';
  vocabulary?: Array<{ word: string; meaning: string }>;
}

export async function listChapterSources() {
  const [chapters, pages, items] = await Promise.all([
    allProgressRows('chapters?select=chapter_number,title_ko,title_mm&order=chapter_number.asc'),
    allProgressRows('chapter_textbook_pages?select=chapter_number&is_generation_context=eq.true&order=chapter_number.asc'),
    allProgressRows('chapter_knowledge_items?select=chapter_number&status=in.(verified,active)&order=chapter_number.asc'),
  ]);
  const textbookCounts = new Map<number, number>();
  const knowledgeCounts = new Map<number, number>();
  for (const row of pages) {
    const ch = Number(row?.chapter_number);
    if (ch >= 1 && ch <= 60) textbookCounts.set(ch, (textbookCounts.get(ch) || 0) + 1);
  }
  for (const row of items) {
    const ch = Number(row?.chapter_number);
    if (ch >= 1 && ch <= 60) knowledgeCounts.set(ch, (knowledgeCounts.get(ch) || 0) + 1);
  }
  const chapterMap = new Map<number, any>();
  for (const row of chapters) chapterMap.set(Number(row?.chapter_number), row);
  return {
    chapters: Array.from({ length: 60 }, (_, idx) => {
      const ch = idx + 1;
      const meta = chapterMap.get(ch);
      return {
        chapter: ch,
        titleKo: cleanText(meta?.title_ko, 160),
        titleMm: cleanText(meta?.title_mm, 160),
        textbookPageCount: textbookCounts.get(ch) || 0,
        knowledgeCount: knowledgeCounts.get(ch) || 0,
      };
    }),
  };
}

export async function chapterContext(
  chapter: number,
  options: { includeTextbook?: boolean; includeKnowledge?: boolean } = {},
) {
  const includeTextbook = options.includeTextbook !== false;
  const includeKnowledge = options.includeKnowledge !== false;
  if (!includeTextbook && !includeKnowledge) {
    throw new Error('Select Official textbook, Verified knowledge, or both.');
  }
  const [chapters, pages, items] = await Promise.all([
    adminRest(`chapters?select=chapter_number,book,title_ko,title_mm,section_name&chapter_number=eq.${chapter}&limit=1`),
    includeTextbook
      ? adminRest(`chapter_textbook_pages?select=page_in_chapter,section_type,content_text&chapter_number=eq.${chapter}&is_generation_context=eq.true&order=page_in_chapter.asc&limit=20`)
      : Promise.resolve([]),
    includeKnowledge
      ? adminRest(`chapter_knowledge_items?select=knowledge_type,label_ko,label_mm,content_ko,content_mm,examples,difficulty&chapter_number=eq.${chapter}&status=in.(verified,active)&order=priority.asc&limit=180`)
      : Promise.resolve([]),
  ]);
  const chapterRow = Array.isArray(chapters) ? chapters[0] : null;
  const pageRows = Array.isArray(pages) ? pages : [];
  const itemRows = Array.isArray(items) ? items : [];
  if (!chapterRow || (!pageRows.length && !itemRows.length)) {
    throw new Error(`Chapter ${chapter} has no approved ${includeTextbook && includeKnowledge ? 'source material' : includeTextbook ? 'official textbook source' : 'verified knowledge'}.`);
  }
  const parts: string[] = [
    `Chapter ${chapter}: ${cleanText(chapterRow.title_ko)} / ${cleanText(chapterRow.title_mm)}`,
  ];
  if (includeTextbook && pageRows.length) {
    parts.push('--- OFFICIAL TEXTBOOK ---');
    parts.push(...pageRows.map((page: any) => `[Official page ${page.page_in_chapter}, ${cleanText(page.section_type)}]\n${String(page.content_text || '')}`));
  }
  if (includeKnowledge && itemRows.length) {
    parts.push('[Verified knowledge]');
    parts.push(...itemRows.map((item: any) => `[${cleanText(item.knowledge_type)}] ${cleanText(item.label_ko)} — ${cleanText(item.content_ko || item.content_mm)} ${JSON.stringify(item.examples || []).slice(0, 800)}`));
  }
  const source = parts.join('\n\n').slice(0, 55_000);
  return { chapter: chapterRow, source, pageRows, itemRows };
}

async function getOrBuildCompactChapterDigest(
  chapter: number,
  options: { includeTextbook?: boolean; includeKnowledge?: boolean },
): Promise<ChapterDigest> {
  const ctx = await chapterContext(chapter, options);
  const hashInput = JSON.stringify({
    includeTextbook: options.includeTextbook !== false,
    includeKnowledge: options.includeKnowledge !== false,
    pages: ctx.pageRows.map((p: any) => [p.section_type, p.content_text]),
    items: ctx.itemRows.map((i: any) => [i.knowledge_type, i.label_ko, i.content_ko, i.content_mm]),
  });
  const sourceHash = computeSimpleSourceHash(hashInput);

  // Only consult global full-chapter cache when both default sources are included
  const canUseSharedCache = options.includeTextbook !== false && options.includeKnowledge !== false;
  if (canUseSharedCache) {
    try {
      const cached = await adminRest(`chapter_digests?select=source_hash,digest&chapter_number=eq.${chapter}&limit=1`);
      const row = Array.isArray(cached) ? cached[0] : null;
      if (row?.source_hash === sourceHash && row?.digest?.chapter === chapter) {
        return row.digest as ChapterDigest;
      }
    } catch {
      // Cache table unavailable or skipped; degrade gracefully to deterministic build
    }
  }

  const digest = buildDeterministicDigest(
    chapter,
    cleanText(ctx.chapter?.title_ko || `Chapter ${chapter}`, 80),
    ctx.pageRows,
    ctx.itemRows,
    sourceHash,
  );

  if (canUseSharedCache) {
    const serialized = JSON.stringify(digest);
    void adminRest('chapter_digests?on_conflict=chapter_number', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        chapter_number: chapter,
        source_hash: sourceHash,
        digest,
        char_count: serialized.length,
        updated_at: new Date().toISOString(),
      }),
    }).catch(() => null);
  }

  return digest;
}

async function loadRecentChapterMemory(chapter: number): Promise<string[]> {
  try {
    const rows = await adminRest(
      `questions?select=question_text,content_payload&chapter_number=eq.${chapter}&order=created_at.desc&limit=20`,
    );
    if (!Array.isArray(rows)) return [];
    return rows
      .map((row: any) => {
        const answer = cleanText(row?.content_payload?.correct_answer, 24);
        const stem = cleanText(row?.question_text, 28);
        return answer || stem;
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function planInstruction(plan: ChapterPlan) {
  if (plan.mode === 'smart') {
    return `Smart mode: inspect the full source and create exactly ${plan.totalCount} questions. Choose only from: ${plan.allowedTypes.join(', ')}. Allocate types according to what the chapter teaches best, while using more than one type when the source supports it.`;
  }
  return `Fixed mode: create exactly this count by type: ${QUESTION_TYPES.map((type) => `${type}=${plan.counts[type]}`).join(', ')}.`;
}

function generationPrompt(schedule: ScheduleRecord, plan: ChapterPlan, source: string) {
  return `You are the MT EPS TOPIK server-side question writer for Myanmar learners.
Create original practice questions using ONLY the approved chapter source below.
${planInstruction(plan)}
Difficulty: ${schedule.difficulty}.

Rules:
- Return valid JSON only: {"questions":[...]}.
- type must be one of vocab, grammar, blank, reading, listening.
- Every question must have exactly four distinct Korean answer choices and exactly one correct answer.
- correct_option is an integer from 1 through 4 and correct_answer exactly matches that choice.
- Write natural, accurate Korean. Write explanations in clear Myanmar language.
- For reading, use passage. For blank, include a visible ____ in passage or question_text.
- For listening, include transcript_kr and speaker_mode (single or double). For double dialogue, label turns Man: and Woman:.
- Do not reproduce a long textbook passage. Build a new exam-style item from the chapter facts.
- Keep question_text under 220 characters, every option under 90, passage/transcript under 700, and explanation_mm under 600.
- Silently solve and check each item before returning it. Remove ambiguous distractors.

Question object:
{"type":"reading","title":"...","passage":"...","question_text":"...","options":[{"id":1,"text":"..."},{"id":2,"text":"..."},{"id":3,"text":"..."},{"id":4,"text":"..."}],"correct_option":1,"correct_answer":"...","explanation_mm":"...","transcript_kr":"optional","speaker_mode":"optional","vocabulary":[{"word":"...","meaning":"..."}]}

APPROVED CHAPTER SOURCE:
${source}`;
}

function extractGeminiText(payload: any) {
  return (payload?.candidates?.[0]?.content?.parts || []).map((part: any) => part?.text || '').join('').trim();
}

export async function callGeminiJson(prompt: string, apiKey: string, image?: Uint8Array, preferredModel?: string, temperature?: number) {
  const configured = cleanText(Deno.env.get('GEMINI_MODEL'), 120);
  const models = [...new Set([sanitizeModelId(preferredModel), configured, ...GEMINI_TEXT_MODELS].filter(Boolean))];
  let lastError = '';
  for (const model of models) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        signal: AbortSignal.timeout(25_000),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': sanitizeProviderApiKey(apiKey) },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [
            { text: prompt },
            ...(image ? [{ inlineData: { mimeType: 'image/png', data: btoa(Array.from(image, (byte) => String.fromCharCode(byte)).join('')) } }] : []),
          ] }],
          generationConfig: { temperature: image ? 0.1 : (temperature ?? 0.3), responseMimeType: 'application/json' },
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok) {
        const text = extractGeminiText(payload);
        if (text) return text;
        lastError = `${model}: Gemini returned no text.`;
        continue;
      }
      const reason = cleanText(payload?.error?.message || `Gemini request failed (${response.status})`, 800);
      lastError = `${model}: ${reason}`;
      const unavailable = /no longer available|not found|unsupported|does not exist/i.test(reason);
      // Like Create, try the next model when one model is unavailable or
      // exhausted. Repeating a day-quota error after 1.5 seconds cannot help.
      if (unavailable || response.status === 429 || response.status >= 500) continue;
      throw new TelegramGeminiError(lastError);
    } catch (error: any) {
      if (error instanceof TelegramGeminiError) throw error;
      lastError = `${model}: ${cleanText(error?.message || 'Gemini request timed out.', 800)}`;
    }
  }
  throw new Error(lastError || 'Gemini did not return a response.');
}

class TelegramGeminiError extends Error {}

function resolveProviderTarget(config: AutomationConfiguration, provider: AiProviderId) {
  if (provider === 'gemini') {
    if (config.geminiKey.length < 20) return null;
    return { provider: 'gemini' as const, apiKey: config.geminiKey, model: config.geminiModel || PROVIDER_META.gemini.defaultModel, baseUrl: PROVIDER_META.gemini.baseUrl };
  }
  if (provider === 'nvidia') {
    if (config.nvidiaKey.length < 20) return null;
    return { provider: 'nvidia' as const, apiKey: config.nvidiaKey, model: config.nvidiaModel || PROVIDER_META.nvidia.defaultModel, baseUrl: PROVIDER_META.nvidia.baseUrl };
  }
  const extra = config.providers?.[provider];
  if (!extra || extra.apiKey.length < 10) return null;
  const model = sanitizeModelId(extra.model, PROVIDER_META[provider].defaultModel);
  const baseUrl = provider === 'custom' ? sanitizeProviderBaseUrl(extra.baseUrl) : PROVIDER_META[provider].baseUrl;
  if (!model || !baseUrl) return null;
  return { provider, apiKey: extra.apiKey, model, baseUrl };
}

function selectProviderForRole(config: AutomationConfiguration, role: 'generate' | 'review') {
  const order: AiProviderId[] = [];
  if (role === 'review' && config.qaProvider && config.qaProvider !== 'same' && config.qaProvider !== 'auto') {
    order.push(config.qaProvider);
  }
  if (config.activeProvider && config.activeProvider !== 'auto') {
    order.push(config.activeProvider);
  }
  order.push('gemini', 'nvidia', ...EXTRA_PROVIDER_IDS);
  for (const id of order) {
    const resolved = resolveProviderTarget(config, id);
    if (resolved) return resolved;
  }
  return null;
}

function selectSecondReviewer(config: AutomationConfiguration, primaryProvider: AiProviderId) {
  if (config.qaProvider !== 'auto' && config.qaProvider !== 'same' && config.qaProvider !== primaryProvider) {
    const explicit = resolveProviderTarget(config, config.qaProvider);
    if (explicit) return explicit;
  }
  if (config.activeProvider !== 'auto' && config.qaProvider === 'same') return null;
  for (const id of ['nvidia', 'gemini', ...EXTRA_PROVIDER_IDS] as AiProviderId[]) {
    if (id === primaryProvider) continue;
    const candidate = resolveProviderTarget(config, id);
    if (candidate) return candidate;
  }
  return null;
}

async function callSingleProviderJson(
  target: { provider: AiProviderId; apiKey: string; model: string; baseUrl: string },
  prompt: string,
  systemPrompt: string,
  image?: Uint8Array,
  temperature?: number,
) {
  const resolvedTemp = temperature ?? 0.25;
  if (target.provider === 'gemini') {
    const raw = await callGeminiJson(prompt, target.apiKey, image, target.model, resolvedTemp);
    return parseJson(raw);
  }
  if (target.provider === 'anthropic') {
    const response = await fetch(`${target.baseUrl}/messages`, {
      method: 'POST',
      signal: AbortSignal.timeout(35_000),
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': target.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: target.model,
        max_tokens: 4096,
        temperature: resolvedTemp,
        system: systemPrompt,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(cleanText(payload?.error?.message || `Anthropic failed (${response.status})`, 500));
    const text = (Array.isArray(payload?.content) ? payload.content : [])
      .filter((item: any) => item?.type === 'text')
      .map((item: any) => String(item?.text || ''))
      .join('')
      .trim();
    if (!text) throw new Error('Anthropic returned no text.');
    return parseJson(text);
  }
  const body: Record<string, unknown> = {
    model: target.model,
    temperature: resolvedTemp,
    max_tokens: 4096,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: prompt },
    ],
  };
  if (['openai', 'deepseek', 'groq'].includes(target.provider)) {
    body.response_format = { type: 'json_object' };
  }
  const response = await fetch(`${target.baseUrl}/chat/completions`, {
    method: 'POST',
    signal: AbortSignal.timeout(35_000),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${target.apiKey}` },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(cleanText(payload?.error?.message || `${PROVIDER_META[target.provider].label} failed (${response.status})`, 500));
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error(`${PROVIDER_META[target.provider].label} returned no text.`);
  return parseJson(content);
}

function parseJson(text: string) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  return JSON.parse(start >= 0 && end >= start ? cleaned.slice(start, end + 1) : cleaned);
}

export function normalizeGeneratedQuestion(raw: any): GeneratedQuestion | null {
  const normalizedType = raw?.type === 'vocabulary' ? 'vocab' : raw?.type;
  if (!QUESTION_TYPES.includes(normalizedType)) return null;
  const options = (Array.isArray(raw?.options) ? raw.options : []).slice(0, 4).map((option: any, index: number) => ({
    id: index + 1,
    text: cleanText(option?.text ?? option, 500),
  }));
  if (options.length !== 4 || options.some((option) => !option.text) || new Set(options.map((option) => option.text.toLowerCase())).size !== 4) return null;
  let correctOption = Number(raw?.correct_option ?? raw?.correctOption);
  const answerText = cleanText(raw?.correct_answer ?? raw?.correctAnswer, 500);
  if (!Number.isInteger(correctOption) || correctOption < 1 || correctOption > 4) {
    const match = options.find((option) => option.text === answerText);
    correctOption = match?.id || 0;
  }
  if (!correctOption) return null;
  if (answerText && answerText !== options[correctOption - 1].text) return null;
  const questionText = cleanText(raw?.question_text ?? raw?.question, 1500);
  if (!questionText) return null;
  const fallbackExpl = `အဖြေမှန်: ${correctOption}. ${options[correctOption - 1].text}`;
  const explanationMm = cleanText(raw?.explanation_mm ?? raw?.explanation, 2500) || fallbackExpl;
  return {
    type: normalizedType,
    title: cleanText(raw?.title || `${normalizedType} practice`, 160),
    passage: String(raw?.passage || '').replace(/\r\n?/g, '\n').trim() || undefined,
    question_text: questionText,
    options,
    correct_option: correctOption,
    correct_answer: options[correctOption - 1].text,
    explanation_mm: explanationMm,
    transcript_kr: cleanText(raw?.transcript_kr, 1000) || undefined,
    speaker_mode: raw?.speaker_mode === 'double' ? 'double' : raw?.speaker_mode === 'single' ? 'single' : undefined,
    vocabulary: (Array.isArray(raw?.vocabulary) ? raw.vocabulary : []).slice(0, 8).map((item: any) => ({ word: cleanText(item?.word, 80), meaning: cleanText(item?.meaning, 160) })).filter((item: any) => item.word),
  };
}

export function validateStudioEditInput(raw: any) {
  for (const [key, max] of [['question_text',1500],['passage',20000],['explanation_mm',2500],['transcript_kr',1000],['title',160]] as const) {
    if (String(raw?.[key] || '').length > max) throw new Error(`${key} is too long. No text was removed.`);
  }
  if (raw?.options?.some((option: any) => String(option?.text || '').length > 500)) throw new Error('An answer option is too long.');
  const normalized = normalizeGeneratedQuestion(raw);
  if (!normalized) throw new Error('Supply four different choices, one matching correct answer and a Myanmar explanation.');
  if (normalized.type === 'listening' && !normalized.transcript_kr) throw new Error('Listening needs an audio transcript.');
  return normalized;
}

export async function reviewEditedStudioQuestion(raw: any, chapter: number, config: AutomationConfiguration, schedule?: ScheduleRecord) {
  const normalized = validateStudioEditInput(raw);
  const digest = await getOrBuildCompactChapterDigest(chapter, {
    includeTextbook: schedule?.include_textbook !== false,
    includeKnowledge: schedule?.include_knowledge !== false,
  });
  const compactSource = sliceDigestForSkills(digest, [normalized.type]);
  const approved = await reviewQuestions([normalized], compactSource, config);
  if (approved.length !== 1) throw new Error('AI QA rejected the edited question. Correct the answer, choices or explanation and try again.');
  return approved[0];
}

async function reviewQuestions(items: GeneratedQuestion[], compactSource: string, config: AutomationConfiguration) {
  const primary = selectProviderForRole(config, 'review');
  if (!primary) throw new Error('Configure an AI provider API key in Settings before reviewing questions.');
  const secondary = selectSecondReviewer(config, primary.provider);
  const qaSystem = 'You independently review EPS-TOPIK questions. Return one valid JSON object only. Never assume the provided correct answer is correct.';
  const accepted: GeneratedQuestion[] = [];
  for (let start = 0; start < items.length; start += 8) {
    const group = items.slice(start, start + 8);
    const material = JSON.stringify(group.map((question, index) => ({ index, ...question })));
    const firstReport = await callSingleProviderJson(
      primary,
      `Check every question against the compact chapter digest. Check Korean and Myanmar spelling, single correct choice, distractor quality, and concise explanation. Return {"reviews":[{"index":0,"approved":true,"issues":[]}]} with one review for every index. If unsure, reject.\nCOMPACT CHAPTER DIGEST:\n${compactSource}\nQUESTIONS:\n${material}`,
      qaSystem,
      undefined,
      0.1,
    );
    if (!Array.isArray(firstReport?.reviews) || firstReport.reviews.length !== group.length) {
      throw new Error(`${PROVIDER_META[primary.provider].label} review is incomplete; questions will not be published.`);
    }
    let finalReport = firstReport;
    if (secondary) {
      finalReport = await callSingleProviderJson(
        secondary,
        `You are the FINAL independent EPS-TOPIK QA reviewer. Verify against the compact chapter digest, Korean and Myanmar spelling, all four options, and the single correct answer. Check the first QA report; any unresolved issue must remain rejected. Return ONLY {"reviews":[{"index":0,"approved":true,"issues":[]}]} covering each index.\nCOMPACT CHAPTER DIGEST:\n${compactSource}\nQUESTIONS:\n${material}\nFIRST REPORT:\n${JSON.stringify(firstReport)}`,
        qaSystem,
        undefined,
        0.1,
      );
      if (!Array.isArray(finalReport?.reviews) || finalReport.reviews.length !== group.length) {
        throw new Error(`${PROVIDER_META[secondary.provider].label} final review is incomplete; questions will not be published.`);
      }
    }
    for (let index = 0; index < group.length; index += 1) {
      const first = firstReport.reviews.find((review: any) => review?.index === index);
      const last = finalReport.reviews.find((review: any) => review?.index === index);
      if (first?.approved === true && last?.approved === true && Array.isArray(first.issues) && !first.issues.length && Array.isArray(last.issues) && !last.issues.length) {
        accepted.push(group[index]);
      }
    }
  }
  return accepted;
}

async function generateChapterQuestions(schedule: ScheduleRecord, plan: ChapterPlan, config: AutomationConfiguration) {
  const generator = selectProviderForRole(config, 'generate');
  if (!generator) throw new Error('Configure an AI provider API key in Settings before generating questions.');
  const [digest, recentMemory] = await Promise.all([
    getOrBuildCompactChapterDigest(plan.chapter, {
      includeTextbook: schedule.include_textbook !== false,
      includeKnowledge: schedule.include_knowledge !== false,
    }),
    loadRecentChapterMemory(plan.chapter),
  ]);
  const requestedSkills: QuestionType[] = plan.mode === 'smart'
    ? (plan.allowedTypes.length ? plan.allowedTypes : ['reading'])
    : QUESTION_TYPES.filter((type) => Number(plan.counts[type] || 0) > 0);
  const slicedContext = sliceDigestForSkills(digest, requestedSkills.length ? requestedSkills : ['reading'], recentMemory);
  const level = normalizeBrainLevel(schedule.difficulty);
  const prompt = buildUnifiedBatchPrompt({
    chapter: plan.chapter,
    difficulty: level,
    planInstruction: planInstruction(plan),
    slicedContext,
    primarySkill: requestedSkills[0] || 'reading',
  });
  let parsed = await callSingleProviderJson(
    generator,
    prompt,
    STATIC_EXAM_SYSTEM_PREFIX,
    undefined,
    normalizedTemperatureFor(level, false),
  );
  let candidates = Array.isArray(parsed) ? parsed : parsed?.questions;
  if (!Array.isArray(candidates)) throw new Error(`Chapter ${plan.chapter} returned no question array.`);

  // Stage 1: Zero-token deterministic code validator + 1-shot auto-repair if all items fail
  const validated: GeneratedQuestion[] = [];
  const allIssues: string[] = [];
  for (const candidate of candidates) {
    const check = validateExamQuestionCode(candidate, recentMemory, level);
    if (check.ok && check.normalized) {
      const normalized = normalizeGeneratedQuestion(check.normalized);
      if (normalized) validated.push(normalized);
    } else {
      allIssues.push(...check.issues);
    }
  }

  if (!validated.length && allIssues.length) {
    const repaired = await callSingleProviderJson(
      generator,
      buildAutoRepairPrompt(JSON.stringify({ questions: candidates }), [...new Set(allIssues)].slice(0, 6)),
      STATIC_EXAM_SYSTEM_PREFIX,
      undefined,
      0.15,
    );
    const repairedList = Array.isArray(repaired) ? repaired : repaired?.questions;
    if (Array.isArray(repairedList)) {
      for (const candidate of repairedList) {
        const check = validateExamQuestionCode(candidate, recentMemory, level);
        if (check.ok && check.normalized) {
          const normalized = normalizeGeneratedQuestion(check.normalized);
          if (normalized) validated.push(normalized);
        }
      }
    }
  }

  if (plan.mode === 'smart') {
    return reviewQuestions(validated.filter((item) => plan.allowedTypes.includes(item.type)).slice(0, plan.totalCount), slicedContext, config);
  }
  const used = emptyCounts();
  const selected = validated.filter((item) => {
    if (used[item.type] >= plan.counts[item.type]) return false;
    used[item.type] += 1;
    return true;
  });
  return reviewQuestions(selected, slicedContext, config);
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function questionHash(chapter: number, item: GeneratedQuestion) {
  return sha256([
    chapter,
    item.type,
    item.passage || '',
    item.transcript_kr || '',
    item.question_text,
    ...item.options.map((option) => option.text),
    item.correct_answer,
  ].join('|').toLowerCase().replace(/\s+/g, ' ').trim());
}

async function saveQuestion(
  schedule: ScheduleRecord,
  runId: string,
  jobId: string,
  chapter: number,
  item: GeneratedQuestion,
  exactHash: string,
  delivery?: { sequenceNumber: number; publishAt: string; outputMode: 'quiz' | 'template' | 'text'; mediaPath: string | null; mediaPaths?: string[]; audioPath?: string | null; draft?: boolean },
) {
  const questionRows = await adminRest('questions', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      content_id: `telegram-${schedule.id.slice(0, 8)}-${crypto.randomUUID()}`,
      chapter_number: chapter,
      generation_job_id: jobId,
      skill: item.type === 'vocab' ? 'vocabulary' : item.type,
      question_family: item.type === 'listening' ? 'telegram_listening' : 'telegram_quiz',
      difficulty: schedule.difficulty === 'mixed' ? null : schedule.difficulty,
      title: item.title,
      passage: item.passage || null,
      question_text: item.question_text,
      speaker_mode: item.speaker_mode || null,
      generation_method: 'telegram_automation',
      verification_status: 'gemini_verified',
      status: 'verified',
      exact_hash: exactHash,
      semantic_group: `telegram:${chapter}:${item.type}`,
      quality_score: 80,
      source_input: `Telegram schedule: ${schedule.name}`,
      content_payload: item,
    }),
  });
  const question = Array.isArray(questionRows) ? questionRows[0] : null;
  if (!question?.id) throw new Error('Question insert returned no ID.');
  await Promise.all([
    adminRest('question_options', {
      method: 'POST',
      body: JSON.stringify(item.options.map((option) => ({ question_id: question.id, position: option.id, option_text: option.text }))),
    }),
    adminRest('question_solutions', {
      method: 'POST',
      body: JSON.stringify({
        question_id: question.id,
        correct_option_position: item.correct_option,
        correct_answer: item.correct_answer,
        explanation_mm: item.explanation_mm,
        transcript_kr: item.transcript_kr || null,
        vocabulary: item.vocabulary || [],
        solution_metadata: { generated_for: 'telegram', schedule_id: schedule.id, run_id: runId },
      }),
    }),
    adminRest('publish_targets', {
      method: 'POST',
      body: JSON.stringify({ question_id: question.id, target: 'telegram', status: 'queued', metadata: { schedule_id: schedule.id, run_id: runId } }),
    }),
    adminRest('telegram_run_items', {
      method: 'POST',
      body: JSON.stringify({
        run_id: runId,
        question_id: question.id,
        chapter_number: chapter,
        question_type: item.type,
        status: delivery?.draft ? 'draft' : delivery ? 'queued' : 'generated',
        sequence_number: delivery?.sequenceNumber || null,
        publish_at: delivery?.publishAt || null,
        output_mode: delivery?.outputMode || null,
        media_path: delivery?.mediaPath || null,
        media_paths: delivery?.mediaPaths || [],
        audio_path: delivery?.audioPath || null,
        studio_settings: schedule.studio_settings?.version === 1 ? schedule.studio_settings : null,
      }),
    }),
  ]);
  return question.id as string;
}

const captions: Record<QuestionType, Record<string, string[]>> = {
  vocab: {
    friendly: ['🌱 오늘의 어휘 한 걸음', '🧠 စကားလုံးလေး စမ်းကြည့်မယ်', '✨ Vocabulary time'],
    exam: ['📘 EPS-TOPIK 어휘 문제', '📝 어휘 실전 연습'],
    challenge: ['🔥 Vocabulary Challenge', '⚡ ဒီစကားလုံး သိလား'],
  },
  grammar: {
    friendly: ['🧩 문법을 맞춰 보세요', '🌿 Grammar practice'],
    exam: ['📘 EPS-TOPIK 문법 문제', '📝 문법 실전 연습'],
    challenge: ['🔥 Grammar Challenge', '⚡ မှန်တဲ့ grammar ကိုရွေးပါ'],
  },
  blank: {
    friendly: ['✍️ 빈칸을 완성해 보세요', '🌱 Blank practice'],
    exam: ['📘 EPS-TOPIK 빈칸 문제', '📝 빈칸 실전 연습'],
    challenge: ['🔥 Fill the Blank', '⚡ အလွတ်နေရာ ဖြည့်မယ်'],
  },
  reading: {
    friendly: ['📖 천천히 읽고 골라 보세요', '🌿 Reading practice'],
    exam: ['📘 EPS-TOPIK 읽기 문제', '📝 읽기 실전 연습'],
    challenge: ['🔥 Reading Challenge', '⚡ ဖတ်ပြီး အဖြေရွေးပါ'],
  },
  listening: {
    friendly: ['🎧 잘 듣고 골라 보세요', '🌿 Listening practice'],
    exam: ['🎧 EPS-TOPIK 듣기 문제', '📝 듣기 실전 연습'],
    challenge: ['🔥 Listening Challenge', '⚡ နားထောင်ပြီး ဖြေပါ'],
  },
};

function captionFor(type: QuestionType, chapter: number, index: number, style: string) {
  const selectedStyle = style === 'mixed' ? (['friendly', 'exam', 'challenge'] as const)[(chapter + index) % 3] : style;
  const choices = captions[type][selectedStyle] || captions[type].friendly;
  return `${choices[(chapter * 7 + index) % choices.length]} · Chapter ${chapter}`;
}

async function telegramApi(method: string, token: string, payload: Record<string, unknown> | FormData) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      signal: AbortSignal.timeout(20_000),
      headers: payload instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 429 && attempt === 0 && Number(data?.parameters?.retry_after) > 0 && !(payload instanceof FormData)) {
      const waitMs = Math.min(15, Math.max(1, Number(data.parameters.retry_after))) * 1000;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      continue;
    }
    if (!response.ok || !data?.ok) throw new Error(cleanText(data?.description || `Telegram ${method} failed (${response.status})`, 500));
    return data.result;
  }
}

export async function sendTelegramTestMessage(ownerId: string, input?: unknown) {
  const text = input == null ? '✅ MT EPS TOPIK test message. Your personal automation connection is working.' : String(input).trim();
  if (!text || text.length > 1000) throw new TelegramConnectionError('Enter a test message from 1 to 1000 characters.');
  const config = await automationConfiguration(ownerId);
  if (!config.telegram) throw new Error('Connect your Telegram bot and channel first.');
  const { bot, chat } = await verifyTelegramChannel(config.telegramToken, config.telegramChatId);
  let sent: any;
  try {
    sent = await telegramApi('sendMessage', config.telegramToken, { chat_id: chat.id, text });
  } catch (error: any) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw new TelegramConnectionError('Telegram did not confirm delivery in time. Check the channel before sending another test.');
    throw new TelegramConnectionError(`Telegram could not send the test: ${cleanText(error?.message || 'Unknown error', 500)}`);
  }
  if (!Number.isSafeInteger(sent?.message_id) || sent.message_id < 1 || String(sent?.chat?.id) !== String(chat.id)) {
    throw new TelegramConnectionError('Telegram did not return a delivery receipt. Check the channel before sending another test.');
  }
  const username = cleanText(chat.username, 64);
  return {
    message: 'Test message sent to your Telegram channel.',
    messageId: sent.message_id,
    channelTitle: cleanText(chat.title || username || chat.id, 160),
    botUsername: bot.username ? `@${cleanText(bot.username, 64)}` : null,
    destination: String(chat.id),
    messageUrl: username ? `https://t.me/${username}/${sent.message_id}` : `https://t.me/c/${String(chat.id).replace(/^-100/, '')}/${sent.message_id}`,
    sentAt: new Date().toISOString(),
  };
}

function pcmToWav(pcm: Uint8Array, sampleRate = 24_000) {
  const buffer = new ArrayBuffer(44 + pcm.length);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const write = (offset: number, value: string) => [...value].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
  write(0, 'RIFF'); view.setUint32(4, 36 + pcm.length, true); write(8, 'WAVE'); write(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  write(36, 'data'); view.setUint32(40, pcm.length, true); bytes.set(pcm, 44);
  return bytes;
}

async function generateListeningWav(transcript: string, apiKey: string) {
  const model = Deno.env.get('GEMINI_TTS_MODEL') || 'gemini-3.1-flash-tts-preview';
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    signal: AbortSignal.timeout(35_000),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: `Read this Korean EPS-TOPIK listening script clearly at a natural exam pace. Do not add any words.\n\n${transcript}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: Deno.env.get('GEMINI_TTS_VOICE') || 'Kore' } } },
      },
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(cleanText(data?.error?.message || `Gemini TTS failed (${response.status})`, 500));
  const inline = (data?.candidates?.[0]?.content?.parts || []).find((part: any) => part?.inlineData?.data)?.inlineData;
  if (!inline?.data) throw new Error('Gemini TTS returned no audio.');
  const binary = atob(inline.data);
  const pcm = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return pcmToWav(pcm);
}

export function chooseOutputMode(configured: ScheduleRecord['output_mode'], type: QuestionType, sequence: number, item?: GeneratedQuestion, studio?: StudioSettings): 'quiz' | 'template' | 'text' {
  if (configured === 'quiz' || configured === 'template' || configured === 'text') return configured;
  if (studio?.version === 1) return normalizeStudioSettings(studio).outputs[type];
  // Reading uses the card to show its passage; listening always needs audio.
  const mode = type === 'reading' || (type === 'vocab' && sequence % 2 === 0) ? 'template' : 'quiz';
  if (mode === 'template' && item) {
    try { renderQuestionCardSvg(1, item, sequence); } catch { return 'quiz'; }
  }
  return mode;
}

const MEDIA_BUCKET = 'telegram-automation-media';

async function storePreparedMedia(ownerId: string, runId: string, bytes: Uint8Array, mime: string) {
  const path = `${ownerId}/${runId}/${crypto.randomUUID()}.${mime === 'image/png' ? 'png' : 'wav'}`;
  const response = await fetch(`${SUPABASE_URL}/storage/v1/object/${MEDIA_BUCKET}/${path}`, {
    method: 'POST', headers: adminHeaders({ 'Content-Type': mime }), body: bytes,
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Could not save prepared media (${response.status}).`);
  return path;
}

async function readPreparedMedia(path: string, ownerId: string) {
  if (!path.startsWith(`${ownerId}/`) || !/^[0-9a-f/-]+\.(png|wav)$/.test(path)) throw new Error('Invalid prepared media path.');
  const response = await fetch(`${SUPABASE_URL}/storage/v1/object/authenticated/${MEDIA_BUCKET}/${path}`, {
    headers: adminHeaders(), signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error('Prepared media is unavailable. Generate a new run.');
  return new Uint8Array(await response.arrayBuffer());
}

export async function deletePreparedMedia(path: string | null) {
  if (!path || !/^[0-9a-f/-]+\.(png|wav)$/.test(path)) return;
  await fetch(`${SUPABASE_URL}/storage/v1/object/${MEDIA_BUCKET}`, {
    method: 'DELETE', headers: adminHeaders(), body: JSON.stringify({ prefixes: [path] }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
}

export async function getStudioControls(ownerId: string) {
  const rows = await adminRest(`telegram_studio_controls?select=*&owner_id=eq.${ownerId}&limit=1`);
  return Array.isArray(rows) && rows[0] ? rows[0] : { owner_id: ownerId, paused: false, daily_limit: 5, timezone: 'Asia/Seoul' };
}

export async function studioIsPaused(schedule: ScheduleRecord) {
  const [rows, controls] = await Promise.all([
    adminRest(`telegram_schedules?select=paused&id=eq.${schedule.id}&limit=1`),
    getStudioControls(schedule.owner_id),
  ]);
  return !Array.isArray(rows) || !rows[0] || rows[0].paused === true || controls.paused === true;
}

export async function deleteDeliveryMedia(delivery: { mediaPath?: string | null; mediaPaths?: string[]; audioPath?: string | null }) {
  for (const path of new Set([delivery.mediaPath, delivery.audioPath, ...(delivery.mediaPaths || [])].filter(Boolean))) await deletePreparedMedia(path!);
}

// Every image and audio asset is finished and checked before a draft is ready.
export async function prepareQuestionDelivery(schedule: ScheduleRecord, runId: string, chapter: number, item: GeneratedQuestion, index: number, config: AutomationConfiguration, forcedMode?: 'quiz' | 'template' | 'text') {
  const outputMode = forcedMode || chooseOutputMode(schedule.output_mode || 'quiz', item.type, index, item, schedule.studio_settings);
  const settings = normalizeStudioSettings(schedule.studio_settings);
  const mediaPaths: string[] = [];
  let audioPath: string | null = null;
  try {
    if (outputMode === 'template') {
      const useLibraryCardStyle = schedule.card_style !== 'studio' || schedule.studio_settings?.version !== 1;
      if (useLibraryCardStyle) {
        if (item.type === 'listening') throw new Error('Listening requires audio; select the Telegram quiz design for this question.');
        const png = await renderQuestionCardPng(chapter, item, index);
        if (config.geminiKey?.length >= 20) {
          const visual = parseJson(await callGeminiJson(`Check this EPS-TOPIK card for legibility, clipping and exact question/options. Return {"approved":true,"issues":[]}. QUESTION: ${JSON.stringify(item)}`, config.geminiKey, png, config.geminiModel));
          if (visual?.approved !== true || !Array.isArray(visual.issues) || visual.issues.length) throw new Error('Gemini rejected the rendered card layout. It was not sent.');
        }
        mediaPaths.push(await storePreparedMedia(schedule.owner_id, runId, png, 'image/png'));
      } else {
        const pages = renderStudioPages(chapter, item, index, settings);
        const images = await renderStudioCardPngs(chapter, item, index, settings);
        for (let pageIndex = 0; pageIndex < images.length; pageIndex++) {
          const page = pages[pageIndex];
          const expected = page.questionPage ? { question: item.question_text, options: item.options, passageLines: page.passageLines } : { passageLines: page.passageLines };
          if (config.geminiKey?.length >= 20) {
            const visual = parseJson(await callGeminiJson(`Verify page ${pageIndex + 1}/${images.length} of an EPS-TOPIK album. This is a ${page.questionPage ? 'question page: question and all four choices must be legible' : 'passage-only page: choices deliberately belong to the final page'}. Check exact text, Korean/Myanmar shaping, clipping and overlap. No answers or listening transcript may be visible. Return only {"approved":true,"issues":[]}. EXPECTED: ${JSON.stringify(expected)}`, config.geminiKey, images[pageIndex], config.geminiModel));
            if (visual?.approved !== true || !Array.isArray(visual.issues) || visual.issues.length) throw new Error(`Gemini rejected page ${pageIndex + 1}. It was not queued.`);
          }
          mediaPaths.push(await storePreparedMedia(schedule.owner_id, runId, images[pageIndex], 'image/png'));
        }
      }
    } else if (outputMode === 'text') {
      studioTextParts(chapter, item, index, settings.branding);
    } else {
      const description = `${captionFor(item.type, chapter, index, schedule.caption_style)}${item.passage ? `\n\n${item.passage}` : ''}`;
      if (description.length > 1024 || item.question_text.length > 300 || item.options.some((option) => option.text.length > 100)) throw new Error('This question exceeds the quiz limits. Select Text or Built-in Image.');
    }
    if (item.type === 'listening') {
      if (!item.transcript_kr) throw new Error('Listening questions require a Korean audio transcript.');
      if (!config.geminiKey || config.geminiKey.length < 20) throw new Error('Listening audio generation requires a Gemini API key in Settings.');
      audioPath = await storePreparedMedia(schedule.owner_id, runId, await generateListeningWav(item.transcript_kr, config.geminiKey), 'audio/wav');
    }
    return { outputMode, mediaPath: mediaPaths[0] || audioPath, mediaPaths, audioPath };
  } catch (error) {
    await deleteDeliveryMedia({ mediaPaths, audioPath });
    throw error;
  }
}

async function publishQuestion(chapter: number, item: GeneratedQuestion, index: number, style: string, outputMode: 'quiz' | 'template' | 'text', config: AutomationConfiguration, ownerId: string, mediaPath: string | null, mediaPaths: string[] = [], audioPath: string | null = null, studio?: StudioSettings) {
  const caption = captionFor(item.type, chapter, index, style);
  const settings = normalizeStudioSettings(studio);
  const sentIds: string[] = [];
  const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (item.type === 'listening' && outputMode !== 'quiz') {
    const path = audioPath || (mediaPath?.endsWith('.wav') ? mediaPath : null);
    if (!path) throw new Error('Listening audio has not been prepared.');
    const form = new FormData();
    form.append('chat_id', config.telegramChatId);
    form.append('caption', caption);
    form.append('document', new Blob([await readPreparedMedia(path, ownerId)], { type: 'audio/wav' }), `chapter-${chapter}-listening.wav`);
    const audio = await telegramApi('sendDocument', config.telegramToken, form);
    sentIds.push(String(audio?.message_id || ''));
  }
  if (outputMode === 'text') {
    for (const text of studioTextParts(chapter, item, index, settings.branding)) {
      const message = await telegramApi('sendMessage', config.telegramToken, { chat_id: config.telegramChatId, text, parse_mode: 'HTML' });
      sentIds.push(String(message?.message_id || ''));
    }
    return sentIds.filter(Boolean).join(',');
  }
  if (outputMode === 'template') {
    const paths = mediaPaths.length ? mediaPaths : mediaPath?.endsWith('.png') ? [mediaPath] : [];
    if (!paths.length || paths.length > 10) throw new Error('The card album has not passed QA.');
    const answer = `အဖြေမှန်: ${item.correct_option}. ${item.correct_answer}`;
    const captionWithAnswer = `${escapeHtml(caption)}\n\n<tg-spoiler>${escapeHtml(answer)}</tg-spoiler>`;
    const shortCaption = caption.length + answer.length + 2 <= 1000 ? captionWithAnswer : escapeHtml(caption);
    const form = new FormData();
    form.append('chat_id', config.telegramChatId);
    if (paths.length === 1) {
      form.append('caption', shortCaption);
      form.append('parse_mode', 'HTML');
      form.append('photo', new Blob([await readPreparedMedia(paths[0], ownerId)], { type: 'image/png' }), `eps-chapter-${chapter}-q${index}.png`);
      const photo = await telegramApi('sendPhoto', config.telegramToken, form);
      sentIds.push(String(photo?.message_id || ''));
    } else {
      const media = [];
      for (let page = 0; page < paths.length; page++) {
        form.append(`page${page}`, new Blob([await readPreparedMedia(paths[page], ownerId)], { type: 'image/png' }), `eps-q${index}-page${page + 1}.png`);
        media.push({ type: 'photo', media: `attach://page${page}`, ...(page === 0 ? { caption: shortCaption, parse_mode: 'HTML' } : {}) });
      }
      form.append('media', JSON.stringify(media));
      const album = await telegramApi('sendMediaGroup', config.telegramToken, form);
      sentIds.push(...(Array.isArray(album) ? album.map((message) => String(message.message_id || '')) : []));
    }
    if (caption.length + answer.length + 2 > 1000) {
      const solution = await telegramApi('sendMessage', config.telegramToken, { chat_id: config.telegramChatId, text: `<tg-spoiler>${escapeHtml(answer)}</tg-spoiler>`, parse_mode: 'HTML' });
      sentIds.push(String(solution?.message_id || ''));
    }
    return sentIds.filter(Boolean).join(',');
  }
  if (item.type === 'listening') {
    // Audio is an essential part of a listening question. Never leak the
    // transcript in a fallback post when TTS fails.
    if (!mediaPath) throw new Error('Listening audio has not been prepared. Generate a new run.');
    const wav = await readPreparedMedia(mediaPath, ownerId);
    const form = new FormData();
    form.append('chat_id', config.telegramChatId);
    form.append('caption', caption);
    form.append('document', new Blob([wav], { type: 'audio/wav' }), `chapter-${chapter}-listening.wav`);
    await telegramApi('sendDocument', config.telegramToken, form);
  }
  const description = `${caption}${item.passage ? `\n\n${item.passage}` : ''}`;
  if (description.length > 1024) throw new Error('Passage exceeds the Telegram quiz description length.');
  const message = await telegramApi('sendPoll', config.telegramToken, {
    chat_id: config.telegramChatId,
    question: cleanText(item.question_text, 300),
    description,
    options: item.options.map((option) => ({ text: option.text })),
    type: 'quiz',
    correct_option_ids: [item.correct_option - 1],
    explanation: cleanText(item.explanation_mm || `အဖြေမှန်: ${item.correct_answer}`, 200),
    is_anonymous: true,
  });
  return String(message?.message_id || '');
}

async function mapLimit<T, R>(items: T[], limit: number, worker: (item: T, index: number) => Promise<R>): Promise<Array<PromiseSettledResult<R>>> {
  const results: Array<PromiseSettledResult<R>> = new Array(items.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      try { results[index] = { status: 'fulfilled', value: await worker(items[index], index) }; }
      catch (reason) { results[index] = { status: 'rejected', reason }; }
    }
  }));
  return results;
}

async function updateRun(runId: string, values: Record<string, unknown>) {
  const rows = await adminRest(`telegram_schedule_runs?id=eq.${runId}`, {
    method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(values),
  });
  return Array.isArray(rows) ? rows[0] : null;
}

function questionCount(plan: ChapterPlan) {
  return plan.mode === 'smart'
    ? plan.totalCount
    : QUESTION_TYPES.reduce((sum, type) => sum + Number(plan.counts[type] || 0), 0);
}

function trimPlan(plan: ChapterPlan, remaining: number): ChapterPlan | null {
  if (remaining < 1) return null;
  if (plan.mode === 'smart') return { ...plan, counts: { ...plan.counts }, allowedTypes: [...plan.allowedTypes], totalCount: Math.min(plan.totalCount, remaining) };
  const counts = emptyCounts();
  let left = remaining;
  for (const type of QUESTION_TYPES) {
    counts[type] = Math.min(Number(plan.counts[type] || 0), left);
    left -= counts[type];
  }
  return QUESTION_TYPES.some((type) => counts[type] > 0)
    ? { ...plan, counts, allowedTypes: [...plan.allowedTypes] }
    : null;
}

function skipPlan(plan: ChapterPlan, skipped: number): ChapterPlan {
  if (skipped < 1) return plan;
  if (plan.mode === 'smart') return { ...plan, totalCount: Math.max(0, plan.totalCount - skipped) };
  const counts = { ...plan.counts };
  let left = skipped;
  for (const type of QUESTION_TYPES) {
    const take = Math.min(counts[type], left);
    counts[type] -= take;
    left -= take;
  }
  return { ...plan, counts };
}

export function plansForRun(schedule: ScheduleRecord) {
  const plans = [...schedule.chapter_plans].sort((a, b) => a.chapter - b.chapter);
  let selected: ChapterPlan[];
  if (schedule.chapter_strategy === 'all' || plans.length <= 1) selected = plans;
  else {
    const count = Math.min(plans.length, Math.max(1, Number(schedule.chapters_per_run || 1)));
    if (schedule.chapter_strategy === 'random') {
      const shuffled = [...plans];
      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const random = new Uint32Array(1);
        crypto.getRandomValues(random);
        const target = random[0] % (index + 1);
        [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
      }
      selected = shuffled.slice(0, count);
    } else {
      const cursor = Math.max(0, Number(schedule.rotation_cursor || 0)) % plans.length;
      selected = Array.from({ length: count }, (_, index) => plans[(cursor + index) % plans.length]);
    }
  }

  const limit = schedule.max_posts_per_run == null ? Number.POSITIVE_INFINITY : Math.max(1, Number(schedule.max_posts_per_run));
  let remaining = limit;
  const limited: ChapterPlan[] = [];
  for (const [index, plan] of selected.entries()) {
    const available = schedule.chapter_strategy === 'sequential' && index === 0
      ? skipPlan(plan, Number(schedule.rotation_question_offset || 0))
      : plan;
    if (questionCount(available) < 1) throw new Error('The saved chapter cursor is out of range. Re-save this schedule.');
    const next = trimPlan(available, remaining);
    if (!next) break;
    limited.push(next);
    remaining -= questionCount(next);
    if (remaining <= 0) break;
  }
  return limited;
}

export function advanceRotation(schedule: ScheduleRecord, selectedPlans: ChapterPlan[]) {
  const ordered = [...schedule.chapter_plans].sort((a, b) => a.chapter - b.chapter);
  let cursor = Number(schedule.rotation_cursor || 0) % ordered.length;
  let offset = Number(schedule.rotation_question_offset || 0);
  for (const plan of selectedPlans) {
    const available = questionCount(skipPlan(ordered[cursor], offset));
    const consumed = questionCount(plan);
    if (consumed < available) { offset += consumed; break; }
    cursor = (cursor + 1) % ordered.length;
    offset = 0;
  }
  return { cursor, offset };
}

export function generationChunks(plans: ChapterPlan[], size = 2) {
  const chunks: ChapterPlan[] = [];
  for (const plan of plans) {
    for (let offset = 0; offset < questionCount(plan); offset += size) {
      const chunk = trimPlan(skipPlan(plan, offset), size);
      if (chunk) chunks.push(chunk);
    }
  }
  return chunks;
}

async function createRun(schedule: ScheduleRecord, trigger: 'schedule' | 'manual' | 'preview', runKey: string, total: number, startAt: string) {
  const rows = await adminRest('telegram_schedule_runs?on_conflict=schedule_id,run_key', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
    body: JSON.stringify({ schedule_id: schedule.id, run_key: runKey, trigger, requested_count: total, scheduled_start_at: startAt, schedule_snapshot: schedule }),
  });
  return Array.isArray(rows) ? rows[0] || null : null;
}

async function getRun(runId: string) {
  const rows = await adminRest(`telegram_schedule_runs?select=*&id=eq.${runId}&limit=1`);
  return Array.isArray(rows) ? rows[0] || null : null;
}

export async function enqueueSchedule(schedule: ScheduleRecord, trigger: 'schedule' | 'manual' | 'preview', runKey: string, startAt = new Date().toISOString()) {
  if (await studioIsPaused(schedule)) throw new Error('Studio or this plan is paused.');
  const selectedPlans = plansForRun(schedule);
  const total = requestedCount(schedule, selectedPlans);
  const run = await createRun(schedule, trigger, runKey, total, startAt);
  if (!run) return null;

  const startedAt = new Date().toISOString();
  const jobRows = await adminRest('generation_jobs', {
    method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({
      job_type: 'telegram_schedule', requested_count: total, status: 'running', started_at: startedAt,
      input_payload: {
        schedule_id: schedule.id,
        trigger,
        chapter_strategy: schedule.chapter_strategy,
        post_times: schedule.post_times,
        post_interval_minutes: schedule.post_interval_minutes,
        max_posts_per_run: schedule.max_posts_per_run,
        chapter_plans: selectedPlans,
      },
    }),
  });
  const jobId = Array.isArray(jobRows) ? String(jobRows[0]?.id || '') : '';
  let sequenceStart = 1;
  const tasks = generationChunks(selectedPlans, schedule.output_mode === 'quiz' ? 2 : 1).map((plan, position) => {
    const expectedCount = questionCount(plan);
    const task = {
      run_id: run.id,
      schedule_id: schedule.id,
      chapter_number: plan.chapter,
      position,
      sequence_start: sequenceStart,
      expected_count: expectedCount,
      plan,
    };
    sequenceStart += expectedCount;
    return task;
  });
  await adminRest('telegram_generation_tasks', { method: 'POST', body: JSON.stringify(tasks) });
  if (schedule.chapter_strategy === 'sequential' && trigger !== 'preview') {
    const { cursor, offset } = advanceRotation(schedule, selectedPlans);
    await adminRest(`telegram_schedules?id=eq.${schedule.id}`, {
      method: 'PATCH', body: JSON.stringify({ rotation_cursor: cursor, rotation_question_offset: offset }),
    });
    schedule.rotation_cursor = cursor;
    schedule.rotation_question_offset = offset;
  }
  const updated = await updateRun(run.id, {
    status: 'running',
    started_at: startedAt,
    generation_job_id: jobId || null,
    ...(trigger === 'preview'
      ? { result: { nextCursor: advanceRotation(schedule, selectedPlans).cursor, nextOffset: advanceRotation(schedule, selectedPlans).offset } }
      : Number(schedule.post_interval_minutes || 0) === 0
        ? { result: { publishIntervalMinutes: 0, immediate: true } }
        : {}),
  });
  await adminRest(`telegram_schedules?id=eq.${schedule.id}`, {
    method: 'PATCH', body: JSON.stringify({ last_run_at: startedAt, last_run_status: 'running' }),
  });
  return runToClient(updated || { ...run, status: 'running', started_at: startedAt, generation_job_id: jobId || null });
}

async function refreshRunProgress(runId: string) {
  const [run, tasks, items] = await Promise.all([
    getRun(runId),
    allProgressRows(`telegram_generation_tasks?select=status,generated_count,duplicate_count,failed_count,error&run_id=eq.${runId}&order=id.asc`),
    allProgressRows(`telegram_run_items?select=status&run_id=eq.${runId}&order=id.asc`),
  ]);
  if (!run) return null;
  const taskRows = Array.isArray(tasks) ? tasks : [];
  const itemRows = Array.isArray(items) ? items : [];
  const generated = taskRows.reduce((sum: number, task: any) => sum + Number(task.generated_count || 0), 0);
  const duplicates = taskRows.reduce((sum: number, task: any) => sum + Number(task.duplicate_count || 0), 0);
  const generationFailures = taskRows.reduce((sum: number, task: any) => sum + Number(task.failed_count || 0), 0);
  const published = itemRows.filter((item: any) => item.status === 'published').length;
  const deliveryFailures = itemRows.filter((item: any) => item.status === 'failed').length;
  const generating = taskRows.some((task: any) => task.status === 'queued' || task.status === 'running');
  const waiting = itemRows.some((item: any) => item.status === 'queued' || item.status === 'generated' || item.status === 'sending' || item.status === 'draft' || item.status === 'held' || item.status === 'editing');
  const failed = generationFailures + deliveryFailures;
  let status = generating ? 'running' : waiting ? 'queued' : published > 0 && failed === 0 && duplicates === 0 && published === Number(run.requested_count || 0)
    ? 'completed' : published > 0 ? 'partial' : 'failed';
  const errors = taskRows.map((task: any) => cleanText(task.error, 500)).filter(Boolean);
  const final = !generating && !waiting;
  const completedAt = final ? new Date().toISOString() : null;
  const updated = await updateRun(runId, {
    status,
    generated_count: generated,
    published_count: published,
    duplicate_count: duplicates,
    failed_count: failed,
    error: errors.length ? errors.join('\n').slice(0, 4000) : null,
    completed_at: completedAt,
  });
  await adminRest(`telegram_schedules?id=eq.${run.schedule_id}`, {
    method: 'PATCH', body: JSON.stringify({ last_run_at: completedAt || run.started_at || run.created_at, last_run_status: status }),
  });
  if (!generating && run.generation_job_id) {
    await adminRest(`generation_jobs?id=eq.${run.generation_job_id}`, {
      method: 'PATCH', body: JSON.stringify({
        status: generated > 0 ? 'completed' : 'failed',
        output_summary: { generated, duplicates, generationFailures },
        error_message: errors.length ? errors.join('\n').slice(0, 4000) : null,
        completed_at: new Date().toISOString(),
      }),
    }).catch(() => null);
  }
  return updated || { ...run, status, generated_count: generated, published_count: published, duplicate_count: duplicates, failed_count: failed, completed_at: completedAt };
}

export async function processGenerationQueue(maxTasks = 3, onlyRunId?: string) {
  const runFilter = onlyRunId ? `&run_id=eq.${onlyRunId}` : '';
  const stale = encodeURIComponent(new Date(Date.now() - 30 * 60_000).toISOString());
  const stranded = await adminRest(`telegram_generation_tasks?select=id,run_id,expected_count&status=eq.running&started_at=lt.${stale}${runFilter}&limit=100`);
  for (const task of Array.isArray(stranded) ? stranded : []) {
    await adminRest(`telegram_generation_tasks?id=eq.${task.id}&status=eq.running`, {
      method: 'PATCH', body: JSON.stringify({ status: 'failed', failed_count: task.expected_count, error: 'Generation timed out. Review this run before retrying.', completed_at: new Date().toISOString() }),
    });
    await refreshRunProgress(task.run_id);
  }
  const rows = await adminRest(`telegram_generation_tasks?select=*&status=eq.queued${runFilter}&order=created_at.asc,position.asc&limit=${Math.max(1, maxTasks)}`);
  const tasks = Array.isArray(rows) ? rows : [];
  const touched = new Set<string>();
  for (const task of tasks) {
    const liveRows = await adminRest(`telegram_schedules?select=*&id=eq.${task.schedule_id}&limit=1`);
    const live = Array.isArray(liveRows) ? liveRows[0] as ScheduleRecord : null;
    const pendingRun = await getRun(task.run_id);
    if (!live || !pendingRun || await studioIsPaused(live) || (pendingRun.trigger === 'schedule' && !live.enabled)) continue;
    const startedAt = new Date().toISOString();
    const claimed = await adminRest(`telegram_generation_tasks?id=eq.${task.id}&status=eq.queued`, {
      method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'running', attempts: Number(task.attempts || 0) + 1, started_at: startedAt }),
    });
    if (!Array.isArray(claimed) || !claimed.length) continue;
    touched.add(task.run_id);
    let generated = 0;
    let duplicates = 0;
    let failed = 0;
    const errors: string[] = [];
    try {
      const [scheduleRows, run] = await Promise.all([
        adminRest(`telegram_schedules?select=*&id=eq.${task.schedule_id}&limit=1`),
        getRun(task.run_id),
      ]);
      const liveSchedule = Array.isArray(scheduleRows) ? scheduleRows[0] as ScheduleRecord : null;
      const schedule = liveSchedule && run ? { ...(run.schedule_snapshot || liveSchedule), paused: liveSchedule.paused } as ScheduleRecord : null;
      if (!schedule || !run) throw new Error('Queued schedule or run no longer exists.');
      const config = await automationConfiguration(schedule.owner_id);
      if (!config.ready) throw new Error('Configure at least one AI provider API key in Settings before generating questions. Your Telegram connection stays saved.');
      const plan = task.plan as ChapterPlan;
      const questions = await generateChapterQuestions(schedule, plan, config);
      generated = questions.length;
      failed += Math.max(0, Number(task.expected_count || 0) - questions.length);
      for (let index = 0; index < questions.length; index += 1) {
        const item = questions[index];
        const sequenceNumber = Number(task.sequence_start || 1) + index;
        try {
          const exactHash = await questionHash(task.chapter_number, item);
          const existing = await adminRest(`questions?select=id&exact_hash=eq.${exactHash}&limit=1`);
          if (Array.isArray(existing) && existing[0]?.id) {
            duplicates += 1;
            await adminRest('telegram_run_items', {
              method: 'POST',
              body: JSON.stringify({
                run_id: task.run_id,
                question_id: existing[0].id,
                chapter_number: task.chapter_number,
                question_type: item.type,
                status: 'duplicate',
                sequence_number: sequenceNumber,
              }),
            }).catch(() => null);
            continue;
          }
          const publishAt = new Date(new Date(run.scheduled_start_at || run.created_at).getTime() + (sequenceNumber - 1) * Number(schedule.post_interval_minutes || 0) * 60_000).toISOString();
          const prepared = await prepareQuestionDelivery(schedule, task.run_id, task.chapter_number, item, sequenceNumber, config);
          try {
            await saveQuestion(schedule, task.run_id, String(run.generation_job_id || ''), task.chapter_number, item, exactHash, { sequenceNumber, publishAt, ...prepared, draft: run.trigger === 'preview' });
          } catch (error) { await deleteDeliveryMedia(prepared); throw error; }
        } catch (error: any) {
          failed += 1;
          errors.push(cleanText(error?.message || error, 500));
        }
      }
      await adminRest(`telegram_generation_tasks?id=eq.${task.id}`, {
        method: 'PATCH', body: JSON.stringify({
          status: 'completed', generated_count: generated, duplicate_count: duplicates, failed_count: failed,
          error: errors.length ? errors.join('\n').slice(0, 2000) : null, completed_at: new Date().toISOString(),
        }),
      });
    } catch (error: any) {
      const reason = cleanText(error?.message || error, 2000);
      await adminRest(`telegram_generation_tasks?id=eq.${task.id}`, {
        method: 'PATCH', body: JSON.stringify({ status: 'failed', failed_count: Number(task.expected_count || 0), error: reason, completed_at: new Date().toISOString() }),
      });
    }
  }
  for (const runId of touched) await refreshRunProgress(runId);
  return { processed: tasks.length, runIds: [...touched] };
}

export async function publishDuePosts(maxItems = 20, onlyRunId?: string) {
  const runFilter = onlyRunId ? `&run_id=eq.${onlyRunId}` : '';
  const stale = encodeURIComponent(new Date(Date.now() - 15 * 60_000).toISOString());
  const uncertain = await adminRest(`telegram_run_items?select=id,run_id&status=eq.sending&delivery_claimed_at=lt.${stale}${runFilter}&limit=100`);
  for (const item of Array.isArray(uncertain) ? uncertain : []) {
    await adminRest(`telegram_run_items?id=eq.${item.id}&status=eq.sending`, {
      method: 'PATCH', body: JSON.stringify({ status: 'failed', error: 'Delivery outcome unknown. Check the channel before retrying manually.' }),
    });
  }
  const now = encodeURIComponent(new Date().toISOString());
  const rows = await adminRest(`telegram_run_items?select=*&status=eq.queued&publish_at=lte.${now}${runFilter}&order=publish_at.asc,id.asc&limit=${Math.max(1, maxItems)}`);
  const items = Array.isArray(rows) ? rows : [];
  const touched = new Set<string>((Array.isArray(uncertain) ? uncertain : []).map((item: any) => item.run_id));
  for (const queued of items) {
    let messageId = '';
    try {
      const earlierTasks = await adminRest(`telegram_generation_tasks?select=status,failed_count&run_id=eq.${queued.run_id}&sequence_start=lt.${queued.sequence_number}&or=(status.in.(queued,running,failed),failed_count.gt.0)&limit=1`);
      const earlierTask = Array.isArray(earlierTasks) ? earlierTasks[0] : null;
      if (earlierTask && (earlierTask.status === 'failed' || Number(earlierTask.failed_count) > 0)) {
        await adminRest(`telegram_run_items?id=eq.${queued.id}&status=eq.queued`, { method: 'PATCH', body: JSON.stringify({ status: 'failed', error: 'An earlier generation task failed; posting order was stopped.' }) });
        touched.add(queued.run_id);
        continue;
      }
      if (earlierTask) continue;
      const priorRows = await adminRest(`telegram_run_items?select=status&run_id=eq.${queued.run_id}&sequence_number=lt.${queued.sequence_number}&status=in.(draft,held,editing,queued,sending,failed)&limit=1`);
      const prior = Array.isArray(priorRows) ? priorRows[0] : null;
      if (prior?.status === 'failed') {
        await adminRest(`telegram_run_items?id=eq.${queued.id}&status=eq.queued`, { method: 'PATCH', body: JSON.stringify({ status: 'failed', error: 'An earlier question failed; posting order was stopped.' }) });
        touched.add(queued.run_id);
        continue;
      }
      if (prior) continue;
      const claim = await adminRest('rpc/claim_telegram_studio_item', { method: 'POST', body: JSON.stringify({ p_item_id: queued.id }) });
      if (!claim?.claimed) { touched.add(queued.run_id); continue; }
      const currentItem = claim.item;
      touched.add(queued.run_id);
      const run = await getRun(queued.run_id);
      if (!run) throw new Error('Queued run no longer exists.');
      const [scheduleRows, questionRows] = await Promise.all([
        adminRest(`telegram_schedules?select=*&id=eq.${run.schedule_id}&limit=1`),
        adminRest(`questions?select=id,content_payload&id=eq.${queued.question_id}&limit=1`),
      ]);
      const schedule = Array.isArray(scheduleRows) ? scheduleRows[0] as ScheduleRecord : null;
      const question = Array.isArray(questionRows) ? questionRows[0] : null;
      if (!schedule || !question?.content_payload) throw new Error('Queued question or schedule no longer exists.');
      const config = await automationConfiguration(schedule.owner_id);
      if (!config.telegram) throw new Error('Your Telegram bot connection is unavailable.');
      const item = (currentItem.content_override || question.content_payload) as GeneratedQuestion;
      const outputMode = ['template', 'quiz', 'text'].includes(currentItem.output_mode)
        ? currentItem.output_mode as 'template' | 'quiz' | 'text'
        : chooseOutputMode(schedule.output_mode || 'quiz', item.type, Number(queued.sequence_number || 1));
      if (await studioIsPaused(schedule)) {
        await adminRest(`telegram_run_items?id=eq.${queued.id}&status=eq.sending`, { method: 'PATCH', body: JSON.stringify({ status: 'queued', delivery_claimed_at: null }) });
        continue;
      }
      messageId = await publishQuestion(queued.chapter_number, item, Number(queued.sequence_number || 1), schedule.caption_style, outputMode, config, schedule.owner_id, currentItem.media_path || null, currentItem.media_paths || [], currentItem.audio_path || null, currentItem.studio_settings || schedule.studio_settings);
      const publishedAt = new Date().toISOString();
      await Promise.all([
        adminRest(`telegram_run_items?id=eq.${queued.id}&status=eq.sending`, { method: 'PATCH', body: JSON.stringify({ status: 'published', telegram_message_id: messageId, published_at: publishedAt }) }),
        adminRest(`publish_targets?question_id=eq.${queued.question_id}&target=eq.telegram`, { method: 'PATCH', body: JSON.stringify({ status: 'published', external_id: messageId, published_at: publishedAt }) }),
        adminRest(`questions?id=eq.${queued.question_id}`, { method: 'PATCH', body: JSON.stringify({ status: 'published', published_at: publishedAt }) }),
      ]);
      await deleteDeliveryMedia({ mediaPath: currentItem.media_path || null, mediaPaths: currentItem.media_paths || [], audioPath: currentItem.audio_path || null });
    } catch (error: any) {
      await adminRest(`telegram_run_items?id=eq.${queued.id}&status=eq.sending`, {
        method: 'PATCH', body: JSON.stringify({ status: 'failed', error: cleanText(error?.message || error, 1000) }),
      }).catch(() => null);
    }
  }
  for (const runId of touched) await refreshRunProgress(runId);
  return { processed: items.length, runIds: [...touched] };
}

export async function runImmediateAutoSendLoop(runId: string, maxWallMs = 85_000) {
  const started = Date.now();
  while (Date.now() - started < maxWallMs) {
    const gen = await processGenerationQueue(1, runId);
    const pub = await publishDuePosts(20, runId);
    const [pendingTasks, pendingItems] = await Promise.all([
      adminRest(`telegram_generation_tasks?select=id&run_id=eq.${runId}&status=in.(queued,running)&limit=1`),
      adminRest(`telegram_run_items?select=id&run_id=eq.${runId}&status=in.(queued,sending)&limit=1`),
    ]);
    const hasTasks = Array.isArray(pendingTasks) && pendingTasks.length > 0;
    const hasItems = Array.isArray(pendingItems) && pendingItems.length > 0;
    if (!hasTasks && !hasItems) break;
    if (gen.processed === 0 && pub.processed === 0) break;
  }
}

export async function executeSchedule(schedule: ScheduleRecord, trigger: 'schedule' | 'manual' | 'preview', runKey: string) {
  const queued = await enqueueSchedule(schedule, trigger, runKey);
  if (!queued) return null;
  await processGenerationQueue(1, queued.id);
  if (trigger !== 'preview') await publishDuePosts(5, queued.id);
  const updated = await getRun(queued.id);
  return updated ? runToClient(updated) : queued;
}

