import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  adminRest,
  automationConfiguration,
  corsHeaders,
  deleteUserAutomationConnection,
  deletePreparedMedia,
  executeSchedule,
  getUserConnection,
  json,
  normalizeScheduleInput,
  prepareQuestionDelivery,
  requireUser,
  runToClient,
  saveUserAutomationConnection,
  scheduleToClient,
  sendTelegramTestMessage,
  type ScheduleRecord,
} from '../_shared/telegram-automation.ts';

async function getOwnedSchedule(id: string, ownerId: string): Promise<ScheduleRecord | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await adminRest(`telegram_schedules?select=*&id=eq.${id}&owner_id=eq.${ownerId}&limit=1`);
  return Array.isArray(rows) ? rows[0] || null : null;
}

async function dashboard(ownerId: string) {
  const [schedules, connection] = await Promise.all([
    adminRest(`telegram_schedules?select=*&owner_id=eq.${ownerId}&order=updated_at.desc&limit=100`),
    getUserConnection(ownerId),
  ]);
  const safeSchedules = Array.isArray(schedules) ? schedules as ScheduleRecord[] : [];
  const scheduleIds = safeSchedules.map((schedule) => schedule.id);
  const runs = scheduleIds.length
    ? await adminRest(`telegram_schedule_runs?select=*&schedule_id=in.(${scheduleIds.join(',')})&order=created_at.desc&limit=100`)
    : [];
  const runIds = (Array.isArray(runs) ? runs : []).map((run: any) => run.id);
  const postRows = runIds.length
    ? await adminRest(`telegram_run_items?select=id,run_id,question_id,chapter_number,question_type,status,publish_at,output_mode,error&run_id=in.(${runIds.join(',')})&order=id.desc&limit=100`)
    : [];
  const questionIds = [...new Set((Array.isArray(postRows) ? postRows : []).map((item: any) => item.question_id).filter(Boolean))];
  const questionRows = questionIds.length
    ? await adminRest(`questions?select=id,content_payload&id=in.(${questionIds.join(',')})`)
    : [];
  const questionById = new Map<string, any>((Array.isArray(questionRows) ? questionRows : []).map((question: any) => [question.id, question.content_payload]));
  const geminiReady = Boolean(connection?.gemini_ready);
  const nvidiaReady = Boolean(connection?.nvidia_ready);
  return {
    configured: { telegram: Boolean(connection), gemini: geminiReady, nvidia: nvidiaReady, ready: Boolean(connection && geminiReady && nvidiaReady) },
    destination: connection?.destination_label || null,
    connection: connection ? {
      connected: true,
      name: connection.name,
      botUsername: connection.bot_username || null,
      destination: connection.destination_label || null,
      channelTitle: connection.channel_title || null,
      geminiReady: connection.gemini_ready,
      nvidiaReady: nvidiaReady,
      updatedAt: connection.updated_at || null,
    } : null,
    schedules: safeSchedules.map(scheduleToClient),
    recentRuns: (Array.isArray(runs) ? runs : []).map(runToClient),
    queuedPosts: (Array.isArray(postRows) ? postRows : []).sort((a: any, b: any) => Number(a.id) - Number(b.id)).map((item: any) => ({
      id: item.id,
      runId: item.run_id,
      chapter: item.chapter_number,
      type: item.question_type,
      status: item.status,
      publishAt: item.publish_at,
      outputMode: item.output_mode || 'quiz',
      questionText: String(questionById.get(item.question_id)?.question_text || ''),
      options: (questionById.get(item.question_id)?.options || []).map((option: any) => String(option.text || '')),
      error: item.error || null,
    })),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!['GET', 'POST'].includes(req.method)) return json({ error: 'Method not allowed.' }, 405);

  try {
    const user = await requireUser(req);
    if (user instanceof Response) return user;
    if (req.method === 'GET') return json(await dashboard(user.id));

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || '');

    if (action === 'save_connection') {
      await saveUserAutomationConnection(user.id, body?.connection || {});
      return json({ ok: true, dashboard: await dashboard(user.id) });
    }

    if (action === 'disconnect_connection') {
      await deleteUserAutomationConnection(user.id);
      return json({ ok: true });
    }

    if (action === 'save_schedule') {
      const normalized = normalizeScheduleInput(body?.schedule, user);
      let rows: any;
      if (normalized.id) {
        const existing = await getOwnedSchedule(normalized.id, user.id);
        if (!existing) return json({ error: 'Schedule not found.' }, 404);
        const { id, ...changes } = normalized;
        rows = await adminRest(`telegram_schedules?id=eq.${id}&owner_id=eq.${user.id}`, {
          method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(changes),
        });
      } else {
        const { id: _unused, ...record } = normalized;
        rows = await adminRest('telegram_schedules', {
          method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(record),
        });
      }
      const saved = Array.isArray(rows) ? rows[0] : null;
      if (!saved) throw new Error('Schedule save returned no record.');
      return json({ ok: true, schedule: scheduleToClient(saved) });
    }

    if (action === 'delete_schedule') {
      const id = String(body?.id || '');
      const existing = await getOwnedSchedule(id, user.id);
      if (!existing) return json({ error: 'Schedule not found.' }, 404);
      await adminRest(`telegram_schedules?id=eq.${id}&owner_id=eq.${user.id}`, { method: 'DELETE' });
      return json({ ok: true });
    }

    if (action === 'set_item_output_mode') {
      const id = Number(body?.id);
      const mode = String(body?.outputMode || '');
      if (!Number.isSafeInteger(id) || id < 1 || !['quiz', 'template'].includes(mode)) return json({ error: 'Invalid post design.' }, 400);
      const rows = await adminRest(`telegram_run_items?select=*&id=eq.${id}&limit=1`);
      const item = Array.isArray(rows) ? rows[0] : null;
      if (!item || item.status !== 'queued') return json({ error: 'Only queued posts can change design.' }, 409);
      if (mode === 'template' && item.question_type === 'listening') return json({ error: 'Listening needs the audio quiz design.' }, 400);
      const runRows = await adminRest(`telegram_schedule_runs?select=schedule_id&id=eq.${item.run_id}&limit=1`);
      const run = Array.isArray(runRows) ? runRows[0] : null;
      const schedule = run ? await getOwnedSchedule(run.schedule_id, user.id) : null;
      if (!schedule) return json({ error: 'Post not found.' }, 404);
      const questions = await adminRest(`questions?select=content_payload&id=eq.${item.question_id}&limit=1`);
      const question = Array.isArray(questions) ? questions[0]?.content_payload : null;
      if (!question) return json({ error: 'Question not found.' }, 404);
      const config = await automationConfiguration(user.id);
      if (!config.ready) return json({ error: 'Connect your Gemini and NVIDIA keys first.' }, 409);
      const prepared = await prepareQuestionDelivery(schedule, item.run_id, item.chapter_number, question, item.sequence_number, config, mode as 'quiz' | 'template');
      const updated = await adminRest(`telegram_run_items?id=eq.${id}&status=eq.queued`, {
        method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ output_mode: mode, media_path: prepared.mediaPath }),
      });
      if (!Array.isArray(updated) || !updated.length) {
        await deletePreparedMedia(prepared.mediaPath);
        return json({ error: 'Post was already sent.' }, 409);
      }
      await deletePreparedMedia(item.media_path || null);
      return json({ ok: true });
    }

    if (action === 'test_send') {
      return json({ ok: true, message: await sendTelegramTestMessage(user.id) });
    }

    if (action === 'run_now') {
      const id = String(body?.id || '');
      const schedule = await getOwnedSchedule(id, user.id);
      if (!schedule) return json({ error: 'Schedule not found.' }, 404);
      const run = await executeSchedule(schedule, 'manual', `manual:${new Date().toISOString()}:${crypto.randomUUID()}`);
      return json({ ok: true, run });
    }

    return json({ error: 'Unknown action.' }, 400);
  } catch (error: any) {
    console.error('telegram-automation error', error);
    return json({ error: error?.message || 'Telegram automation failed.', run: error?.run || undefined }, 500);
  }
});
