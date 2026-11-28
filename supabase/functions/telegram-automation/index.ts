import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  adminRest,
  automationConfiguration,
  corsHeaders,
  deleteUserAutomationConnection,
  deletePreparedMedia,
  deleteDeliveryMedia,
  enqueueSchedule,
  executeSchedule,
  getStudioControls,
  getUserConnection,
  json,
  listChapterSources,
  normalizeScheduleInput,
  processGenerationQueue,
  prepareQuestionDelivery,
  requireUser,
  reviewEditedStudioQuestion,
  runImmediateAutoSendLoop,
  validateStudioEditInput,
  runToClient,
  connectTelegramBot,
  syncUserAutomationKeys,
  scheduleToClient,
  sendTelegramTestMessage,
  type ScheduleRecord,
} from '../_shared/telegram-automation.ts';
import { normalizeStudioSettings } from '../_shared/studio-layout.ts';
import { TelegramConnectionError } from '../_shared/telegram-connection.ts';

async function getOwnedSchedule(id: string, ownerId: string): Promise<ScheduleRecord | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await adminRest(`telegram_schedules?select=*&id=eq.${id}&owner_id=eq.${ownerId}&limit=1`);
  return Array.isArray(rows) ? rows[0] || null : null;
}

async function dashboard(ownerId: string) {
  const [schedules, connection, controls, chapterSourceResult] = await Promise.all([
    adminRest(`telegram_schedules?select=*&owner_id=eq.${ownerId}&order=updated_at.desc&limit=100`),
    getUserConnection(ownerId),
    getStudioControls(ownerId),
    listChapterSources().catch(() => ({ chapters: [] })),
  ]);
  const safeSchedules = Array.isArray(schedules) ? schedules as ScheduleRecord[] : [];
  const scheduleIds = safeSchedules.map((schedule) => schedule.id);
  const runs = scheduleIds.length
    ? await adminRest(`telegram_schedule_runs?select=*&schedule_id=in.(${scheduleIds.join(',')})&order=created_at.desc&limit=100`)
    : [];
  const runIds = (Array.isArray(runs) ? runs : []).map((run: any) => run.id);
  if (runIds.length) {
    const stale = encodeURIComponent(new Date(Date.now() - 20 * 60_000).toISOString());
    await adminRest(`telegram_run_items?run_id=in.(${runIds.join(',')})&status=eq.editing&updated_at=lt.${stale}`, {
      method: 'PATCH', body: JSON.stringify({ status: 'held', qa_status: 'rejected', error: 'Edit review timed out. Your text is saved; open Edit card and recheck it.' }),
    });
  }
  const postRows = runIds.length
    ? await adminRest(`telegram_run_items?select=*&run_id=in.(${runIds.join(',')})&order=id.desc&limit=500`)
    : [];
  const questionIds = [...new Set((Array.isArray(postRows) ? postRows : []).map((item: any) => item.question_id).filter(Boolean))];
  const questionRows = questionIds.length
    ? await adminRest(`questions?select=id,content_payload&id=in.(${questionIds.join(',')})`)
    : [];
  const questionById = new Map<string, any>((Array.isArray(questionRows) ? questionRows : []).map((question: any) => [question.id, question.content_payload]));
  const geminiReady = Boolean(connection?.gemini_ready);
  const nvidiaReady = Boolean(connection?.nvidia_ready);
  const providerReady = Boolean(connection?.provider_ready || geminiReady || nvidiaReady);
  return {
    controls: { paused: controls.paused, dailyLimit: controls.daily_limit, timezone: controls.timezone, lastPublishAt: controls.last_claim_at || null },
    configured: { telegram: Boolean(connection), gemini: geminiReady, nvidia: nvidiaReady, providerReady, ready: Boolean(connection && providerReady) },
    destination: connection?.destination_label || null,
    connection: connection ? {
      connected: true,
      name: connection.name,
      botUsername: connection.bot_username || null,
      destination: connection.destination_label || null,
      channelTitle: connection.channel_title || null,
      geminiReady: connection.gemini_ready,
      nvidiaReady: nvidiaReady,
      providerReady,
      updatedAt: connection.updated_at || null,
    } : null,
    schedules: safeSchedules.map(scheduleToClient),
    chapterSources: chapterSourceResult.chapters,
    recentRuns: (Array.isArray(runs) ? runs : []).map(runToClient),
    queuedPosts: (Array.isArray(postRows) ? postRows : []).sort((a: any, b: any) => Number(a.id) - Number(b.id)).map((item: any) => ({
      id: item.id,
      runId: item.run_id,
      scheduleId: (Array.isArray(runs) ? runs : []).find((run: any) => run.id === item.run_id)?.schedule_id,
      sequence: item.sequence_number,
      chapter: item.chapter_number,
      type: item.question_type,
      status: item.status,
      publishAt: item.publish_at,
      outputMode: item.output_mode || 'quiz',
      content: item.content_override || questionById.get(item.question_id),
      studioSettings: item.studio_settings || undefined,
      imageCount: item.media_paths?.length || (item.media_path?.endsWith('.png') ? 1 : 0),
      qaStatus: item.qa_status || 'approved',
      revision: item.revision || 0,
      questionText: String((item.content_override || questionById.get(item.question_id))?.question_text || ''),
      options: ((item.content_override || questionById.get(item.question_id))?.options || []).map((option: any) => String(option.text || '')),
      error: item.error || null,
    })),
  };
}

async function getOwnedItem(id: number, ownerId: string) {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const rows = await adminRest(`telegram_run_items?select=*&id=eq.${id}&limit=1`);
  const item = Array.isArray(rows) ? rows[0] : null;
  if (!item) return null;
  const runs = await adminRest(`telegram_schedule_runs?select=*&id=eq.${item.run_id}&limit=1`);
  const run = Array.isArray(runs) ? runs[0] : null;
  const schedule = run ? await getOwnedSchedule(run.schedule_id, ownerId) : null;
  return schedule ? { item, run, schedule } : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!['GET', 'POST'].includes(req.method)) return json({ error: 'Method not allowed.' }, 405);

  try {
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const action = String(body?.action || '');
    // Bootstrap verifies the bot and its channel admin rights before any write.
    if (req.method === 'POST' && action === 'save_connection') {
      let previousOwnerId: string | undefined;
      if (req.headers.get('Authorization') || req.headers.get('x-telegram-bot-token')) {
        const previous = await requireUser(req);
        if (!(previous instanceof Response)) previousOwnerId=previous.id;
      }
      try {
        const ownerId=await connectTelegramBot(body.connection || {},previousOwnerId);
        return json({ok:true,dashboard:await dashboard(ownerId)});
      } catch (error: any) {
        if (error instanceof TelegramConnectionError) return json({error:error.message},400);
        throw error;
      }
    }
    const user = await requireUser(req);
    if (user instanceof Response) return user;
    if (!req.headers.get('x-telegram-bot-token')) await adminRest('telegram_automation_owners?on_conflict=owner_id',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates'},body:JSON.stringify({owner_id:user.id})});
    if (req.method === 'GET') return json(await dashboard(user.id));
    if (body.providerKeys && ['save_schedule','preview_schedule','run_now','auto_send_now','edit_post'].includes(action)) await syncUserAutomationKeys(user.id,body.providerKeys);

    if (action === 'chapter_sources') {
      return json(await listChapterSources());
    }

    if (action === 'save_controls') {
      const controls = body?.controls || {};
      const limit = Number(controls.dailyLimit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 10000 || !['Asia/Seoul','Asia/Yangon','UTC'].includes(controls.timezone)) return json({ error: 'Choose a daily limit from 1 to 10000 and a supported timezone.' }, 400);
      await adminRest('telegram_studio_controls?on_conflict=owner_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ owner_id: user.id, paused: controls.paused === true, daily_limit: limit, timezone: controls.timezone, updated_at: new Date().toISOString() }) });
      return json({ ok: true });
    }

    if (action === 'pause_schedule') {
      const schedule = await getOwnedSchedule(String(body?.id || ''), user.id);
      if (!schedule) return json({ error: 'Plan not found.' }, 404);
      await adminRest(`telegram_schedules?id=eq.${schedule.id}&owner_id=eq.${user.id}`, { method: 'PATCH', body: JSON.stringify({ paused: body.paused === true }) });
      return json({ ok: true });
    }

    if (action === 'preview_schedule') {
      const schedule = await getOwnedSchedule(String(body?.id || ''), user.id);
      if (!schedule) return json({ error: 'Plan not found.' }, 404);
      const run = await enqueueSchedule(schedule, 'preview', `preview:${crypto.randomUUID()}`);
      if (!run) throw new Error('Could not create preview.');
      EdgeRuntime.waitUntil(processGenerationQueue(1, run.id).catch((error) => console.error('Studio preview generation failed', error)));
      return json({ ok: true, run }, 202);
    }

    if (action === 'publish_preview') {
      const id = String(body?.id || '');
      if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isFinite(Date.parse(body?.startAt))) return json({ error: 'Choose a valid run and future time.' }, 400);
      const result = await adminRest('rpc/queue_telegram_studio_run', { method: 'POST', body: JSON.stringify({ p_run_id: id, p_owner_id: user.id, p_start_at: body.startAt, p_interval: Number(body.intervalMinutes) }) });
      return json({ ok: true, result });
    }

    if (action === 'hold_post') {
      const owned = await getOwnedItem(Number(body?.id), user.id);
      if (!owned) return json({ error: 'Post not found.' }, 404);
      const rows = await adminRest(`telegram_run_items?id=eq.${owned.item.id}&status=eq.queued`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'held', error: 'Held by you. Choose a new time to resume.' }) });
      if (!Array.isArray(rows) || !rows.length) return json({ error: 'This post is no longer queued. Refresh Studio.' }, 409);
      return json({ ok: true });
    }

    if (action === 'edit_post') {
      const owned = await getOwnedItem(Number(body?.id), user.id);
      if (!owned) return json({ error: 'Post not found.' }, 404);
      const { item, schedule } = owned;
      if (!['draft','held','queued'].includes(item.status)) return json({ error: 'Only unsent draft, held or queued questions can be edited.' }, 409);
      if (body.content?.type !== item.question_type || !['text','template','quiz'].includes(body.outputMode)) return json({ error: 'Keep the original question type and choose a valid output.' }, 400);
      const settings = normalizeStudioSettings(body.studioSettings);
      const editedContent = validateStudioEditInput(body.content);
      const config = await automationConfiguration(user.id);
      if (!config.ready) return json({ error: 'Configure an AI provider API key in Settings before reviewing edits.' }, 409);
      const revision = Number(body.revision);
      if (!Number.isSafeInteger(revision) || revision < 0) return json({ error: 'Refresh this post before editing.' }, 409);
      const claimed = await adminRest(`telegram_run_items?id=eq.${item.id}&revision=eq.${revision}&status=in.(draft,held,queued)`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'editing', qa_status: 'checking', revision: revision + 1, content_override: editedContent, studio_settings: settings, output_mode: body.outputMode, error: null }) });
      if (!Array.isArray(claimed) || !claimed.length) return json({ error: 'The post changed while you edited it. Refresh Studio.' }, 409);
      EdgeRuntime.waitUntil((async () => {
        let prepared: Awaited<ReturnType<typeof prepareQuestionDelivery>> | null = null;
        try {
          const content = await reviewEditedStudioQuestion(editedContent, item.chapter_number, config, schedule);
          prepared = await prepareQuestionDelivery({ ...schedule, studio_settings: settings }, item.run_id, item.chapter_number, content, item.sequence_number, config, body.outputMode);
          await adminRest(`telegram_run_items?id=eq.${item.id}&revision=eq.${revision + 1}&status=eq.editing`, { method: 'PATCH', body: JSON.stringify({ content_override: content, studio_settings: settings, status: item.status === 'draft' ? 'draft' : 'held', qa_status: 'approved', output_mode: prepared.outputMode, media_path: prepared.mediaPath, media_paths: prepared.mediaPaths, audio_path: prepared.audioPath, error: null }) });
          await deleteDeliveryMedia({ mediaPath: item.media_path, mediaPaths: item.media_paths, audioPath: item.audio_path });
        } catch (error: any) {
          if (prepared) await deleteDeliveryMedia(prepared);
          await adminRest(`telegram_run_items?id=eq.${item.id}&revision=eq.${revision + 1}&status=eq.editing`, { method: 'PATCH', body: JSON.stringify({ status: 'held', qa_status: 'rejected', content_override: editedContent, studio_settings: settings, error: String(error?.message || 'Edit QA failed.').slice(0,1000) }) }).catch(() => null);
        }
      })());
      return json({ ok: true, reviewing: true }, 202);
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

    if (action === 'set_item_output_mode') return json({ error: 'Open Edit card in Telegram Studio to review and change the output.' }, 409);

    if (action === 'test_send') {
      try {
        return json({ ok: true, ...await sendTelegramTestMessage(user.id, body.text) });
      } catch (error: any) {
        if (error instanceof TelegramConnectionError) return json({ error: error.message, stage: 'telegram_test' }, 422);
        throw error;
      }
    }

    if (action === 'run_now') {
      const id = String(body?.id || '');
      const schedule = await getOwnedSchedule(id, user.id);
      if (!schedule) return json({ error: 'Schedule not found.' }, 404);
      const run = await executeSchedule(schedule, 'manual', `manual:${new Date().toISOString()}:${crypto.randomUUID()}`);
      return json({ ok: true, run });
    }

    if (action === 'auto_send_now') {
      const config = await automationConfiguration(user.id);
      if (!config.telegram) return json({ error: 'Connect your Telegram bot and channel first.' }, 409);
      if (!config.ready) return json({ error: 'Configure an AI provider API key in Settings before starting Auto-Send.' }, 409);

      let schedule: ScheduleRecord | null = null;
      if (body?.schedule) {
        const normalized = normalizeScheduleInput(body.schedule, user);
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
        schedule = Array.isArray(rows) ? rows[0] || null : null;
      } else if (body?.id) {
        schedule = await getOwnedSchedule(String(body.id), user.id);
      }
      if (!schedule) return json({ error: 'Save or configure a plan before starting Auto-Send.' }, 404);

      const immediateSchedule: ScheduleRecord = {
        ...schedule,
        post_interval_minutes: 0,
      };
      const run = await enqueueSchedule(immediateSchedule, 'manual', `autosend:${crypto.randomUUID()}`, new Date().toISOString());
      if (!run) throw new Error('Could not queue Auto-Send run.');
      EdgeRuntime.waitUntil(runImmediateAutoSendLoop(run.id).catch((error) => console.error('Generator Auto-Send loop failed', error)));
      return json({ ok: true, run, schedule: scheduleToClient(schedule) }, 202);
    }

    return json({ error: 'Unknown action.' }, 400);
  } catch (error: any) {
    console.error('telegram-automation error', error);
    return json({ error: error?.message || 'Telegram automation failed.', run: error?.run || undefined }, 500);
  }
});

