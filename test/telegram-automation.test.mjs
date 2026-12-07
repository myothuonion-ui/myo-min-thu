import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.Deno = { env: { get: (name) => ({ SUPABASE_URL: 'https://project.example', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test' })[name] || '' } };

const { scheduledRunKey, upcomingRuns, plansForRun, advanceRotation, chooseOutputMode, requireUser, normalizeScheduleInput, generationChunks, prepareQuestionDelivery, publishDuePosts } = await import('../supabase/functions/_shared/telegram-automation.ts');
const { renderQuestionCardSvg } = await import('../supabase/functions/_shared/telegram-card.ts');

test('a delayed cron tick catches up once without shifting the run key', () => {
  const schedule = { enabled: true, timezone: 'Asia/Seoul', post_times: ['20:00'], local_time: '20:00', days_of_week: [1] };
  assert.equal(scheduledRunKey(schedule, new Date('2026-09-28T11:03:00Z')), '2026-09-28T20:00@Asia/Seoul');
  assert.equal(scheduledRunKey(schedule, new Date('2026-09-28T11:05:00Z')), null);
  assert.equal(scheduledRunKey({ ...schedule, days_of_week: [2] }, new Date('2026-09-28T11:03:00Z')), null);
});

test('preparation occurs before the planned post time', () => {
  const schedule = { enabled: true, timezone: 'Asia/Seoul', post_times: ['20:00'], local_time: '20:00', days_of_week: [1] };
  const [slot] = upcomingRuns(schedule, new Date('2026-09-28T10:00:00Z'));
  assert.equal(slot.runKey, '2026-09-28T20:00@Asia/Seoul');
  assert.equal(slot.startAt, '2026-09-28T11:00:00.000Z');
  assert.equal(upcomingRuns(schedule, new Date('2026-09-28T10:00:47Z'))[0].startAt, '2026-09-28T11:00:00.000Z');
  assert.deepEqual(upcomingRuns(schedule, new Date('2026-09-28T09:59:00Z')), []);
});

test('a template-only schedule rejects listening questions before it is saved', () => {
  assert.throws(() => normalizeScheduleInput({
    name: 'Practice', postTimes: ['20:00'], daysOfWeek: [1], outputMode: 'template',
    chapterPlans: [{ chapter: 1, mode: 'fixed', counts: { vocab: 0, grammar: 0, blank: 0, reading: 0, listening: 1 } }],
  }, { id: '12345678-1234-1234-1234-123456789abc', email: 'owner@example.com' }), /Listening needs an audio quiz/);
});

test('partial per-run limits continue a chapter before rotating', () => {
  const chapter = (number) => ({ chapter: number, mode: 'fixed', counts: { vocab: 5, grammar: 2, blank: 0, reading: 0, listening: 0 }, totalCount: 7, allowedTypes: ['vocab', 'grammar'] });
  const schedule = { chapter_plans: [chapter(1), chapter(2)], chapter_strategy: 'sequential', chapters_per_run: 1, max_posts_per_run: 3, rotation_cursor: 0, rotation_question_offset: 0 };
  const first = plansForRun(schedule);
  assert.equal(first[0].counts.vocab, 3);
  let next = advanceRotation(schedule, first);
  assert.deepEqual(next, { cursor: 0, offset: 3 });
  Object.assign(schedule, { rotation_cursor: next.cursor, rotation_question_offset: next.offset });
  const second = plansForRun(schedule);
  assert.equal(second[0].counts.vocab, 2);
  assert.equal(second[0].counts.grammar, 1);
  next = advanceRotation(schedule, second);
  assert.deepEqual(next, { cursor: 0, offset: 6 });
  Object.assign(schedule, { rotation_cursor: next.cursor, rotation_question_offset: next.offset });
  const third = plansForRun(schedule);
  assert.equal(third[0].counts.grammar, 1);
  assert.deepEqual(advanceRotation(schedule, third), { cursor: 1, offset: 0 });
});

test('a question receives exactly one chosen output design', () => {
  assert.equal(chooseOutputMode('quiz', 'reading', 1), 'quiz');
  assert.equal(chooseOutputMode('template', 'vocab', 1), 'template');
  assert.equal(chooseOutputMode('auto', 'reading', 1), 'template');
  assert.equal(chooseOutputMode('auto', 'vocab', 2), 'template');
  assert.equal(chooseOutputMode('auto', 'listening', 2), 'quiz');
});

test('the four-choice card escapes content and rejects overflow', () => {
  const item = { type: 'blank', title: 'Question', question_text: '다음 중 맞는 것은?', options: ['첫째', '둘째', '<wrong>', '넷째'].map((text, index) => ({ id: index + 1, text })) };
  const svg = renderQuestionCardSvg(8, item, 3);
  assert.match(svg, /Chapter 8 · BLANK · Q03/);
  assert.match(svg, /&lt;wrong&gt;/);
  assert.doesNotMatch(svg, /<wrong>/);
  assert.equal((svg.match(/fill="#fff" stroke="#e2e8f0"/g) || []).length, 4);
  assert.throws(() => renderQuestionCardSvg(8, { ...item, options: item.options.slice(0, 3) }, 3), /four answer/);
  assert.throws(() => renderQuestionCardSvg(8, { ...item, question_text: '한'.repeat(300) }, 3), /fit|overflow/);
});

test('the authenticated user comes from Supabase Auth, not an unverified token payload', async () => {
  const original = globalThis.fetch;
  let called = false;
  globalThis.fetch = async (url, init) => {
    called = true;
    assert.equal(url, 'https://project.example/auth/v1/user');
    assert.equal(init.headers.Authorization, 'Bearer forged-token');
    return new Response(JSON.stringify({ id: '12345678-1234-1234-1234-123456789abc', email: 'owner@example.com' }), { status: 200 });
  };
  try {
    const user = await requireUser(new Request('https://project.example', { headers: { Authorization: 'Bearer forged-token' } }));
    assert.equal(called, true);
    assert.equal(user.id, '12345678-1234-1234-1234-123456789abc');
    globalThis.fetch = async () => new Response('{}', { status: 401 });
    const denied = await requireUser(new Request('https://project.example', { headers: { Authorization: 'Bearer forged-token' } }));
    assert.equal(denied.status, 401);
  } finally { globalThis.fetch = original; }
});

test('large fixed and smart plans preserve their counts in bounded generation tasks', () => {
  const fixed = { chapter: 1, mode: 'fixed', counts: { vocab: 100, grammar: 30, blank: 1, reading: 0, listening: 0 }, totalCount: 1, allowedTypes: ['vocab', 'grammar', 'blank'] };
  const smart = { ...fixed, chapter: 2, mode: 'smart', totalCount: 99 };
  const chunks = generationChunks([fixed, smart], 2);
  assert.equal(chunks.length, 116);
  const fixedChunks = chunks.filter((plan) => plan.chapter === 1);
  for (const type of Object.keys(fixed.counts)) assert.equal(fixedChunks.reduce((n, plan) => n + plan.counts[type], 0), fixed.counts[type]);
  assert.equal(chunks.filter((plan) => plan.chapter === 2).reduce((n, plan) => n + plan.totalCount, 0), 99);
  for (const plan of chunks) assert.ok(plan.mode === 'smart' ? plan.totalCount <= 2 : Object.values(plan.counts).reduce((a,b) => a+b,0) <= 2);
});

const sample = { type: 'reading', title: 'Practice', question_text: '다음 중 맞는 것은?', options: ['첫째', '둘째', '셋째', '넷째'].map((text, index) => ({ id: index + 1, text })), correct_option: 1, correct_answer: '첫째', explanation_mm: 'ပထမအဖြေက မှန်ပါတယ်။' };

test('Auto falls back to quiz before queueing a card that cannot fit', async () => {
  const long = { ...sample, question_text: '한'.repeat(200) };
  assert.equal(chooseOutputMode('auto', 'reading', 1, long), 'quiz');
  const prepared = await prepareQuestionDelivery({ output_mode: 'auto', caption_style: 'exam' }, 'run', 1, long, 1, {});
  assert.deepEqual(prepared, { outputMode: 'quiz', mediaPath: null, mediaPaths: [], audioPath: null });
});

test('a listening item without audio material never becomes deliverable', async () => {
  await assert.rejects(prepareQuestionDelivery({ output_mode: 'quiz', caption_style: 'exam' }, 'run', 1, { ...sample, type: 'listening' }, 1, {}), /audio transcript/);
});

test('delivery uses the design from the atomic claim and cached media without calling AI', async () => {
  const original = globalThis.fetch;
  const owner = '12345678-1234-1234-1234-123456789abc';
  const media = `${owner}/12345678-1234-1234-1234-123456789abc/12345678-1234-1234-1234-123456789abc.png`;
  let sent = 0;
  globalThis.fetch = async (url, init = {}) => {
    const json = (value) => new Response(JSON.stringify(value));
    const path = String(url).split('/rest/v1/')[1] || '';
    if (String(url).includes('/storage/v1/object/authenticated/')) return new Response(new Uint8Array([137,80,78,71]));
    if (String(url).includes('/storage/v1/')) return json({});
    if (String(url).startsWith('https://api.telegram.org/')) {
      assert.match(String(url), /sendPhoto$/);
      assert.ok(init.body instanceof FormData);
      assert.ok(String(init.body.get('caption') || '').trim().length > 0);
      assert.doesNotMatch(String(init.body.get('caption') || ''), /<tg-spoiler>|အဖြေမှန်/s);
      assert.equal(init.body.get('parse_mode'), 'HTML');
      assert.ok(init.body.get('photo') instanceof Blob);
      sent++;
      return json({ ok: true, result: { message_id: 42 } });
    }
    assert.ok(path, `Unexpected external request: ${url}`);
    if (path.startsWith('rpc/claim_telegram_studio_item')) return json({claimed:true,item:{id:1,run_id:'run',question_id:'question',output_mode:'template',media_path:media}});
    if (path.startsWith('telegram_studio_controls')) return json([]);
    if (path.startsWith('rpc/telegram_get_user_connection_secret')) return json(JSON.stringify({ telegramToken:'12345:fake_token',telegramChatId:'-10012345',geminiKey:'fake_gemini',nvidiaKey:'fake_nvidia' }));
    if (init.method === 'PATCH') {
      const update = JSON.parse(init.body);
      if (update.status === 'sending') return json([{ id:1,run_id:'run',question_id:'question',output_mode:'template',media_path:media }]);
      return json([]);
    }
    if (path.startsWith('telegram_schedule_runs')) return json([{ id:'run',schedule_id:'schedule',requested_count:1 }]);
    if (path.startsWith('telegram_schedules')) return json([{ id:'schedule',owner_id:owner,caption_style:'exam',output_mode:'quiz' }]);
    if (path.startsWith('questions')) return json([{ id:'question',content_payload:sample }]);
    if (path.startsWith('telegram_generation_tasks')) return json([]);
    if (path.includes('status=eq.queued&publish_at=')) return json([{ id:1,run_id:'run',question_id:'question',chapter_number:1,sequence_number:1,output_mode:'quiz' }]);
    if (path.startsWith('telegram_run_items')) return json([]);
    throw new Error(`Unexpected database request: ${path}`);
  };
  try { await publishDuePosts(1); assert.equal(sent, 1); } finally { globalThis.fetch = original; }
});

