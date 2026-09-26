import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  adminRest,
  corsHeaders,
  deleteUserAutomationConnection,
  executeSchedule,
  getUserConnection,
  json,
  normalizeScheduleInput,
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
  const ready = Boolean(connection?.gemini_ready);
  return {
    configured: { telegram: Boolean(connection), gemini: ready, ready: Boolean(connection && ready) },
    destination: connection?.destination_label || null,
    connection: connection ? {
      connected: true,
      name: connection.name,
      botUsername: connection.bot_username || null,
      destination: connection.destination_label || null,
      channelTitle: connection.channel_title || null,
      geminiReady: connection.gemini_ready,
      updatedAt: connection.updated_at || null,
    } : null,
    schedules: safeSchedules.map(scheduleToClient),
    recentRuns: (Array.isArray(runs) ? runs : []).map(runToClient),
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
