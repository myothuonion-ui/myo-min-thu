import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  adminRest,
  corsHeaders,
  enqueueSchedule,
  json,
  processGenerationQueue,
  publishDuePosts,
  requireSchedulerSecret,
  scheduledRunKey,
  type ScheduleRecord,
} from '../_shared/telegram-automation.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  try {
    const authError = await requireSchedulerSecret(req);
    if (authError) return authError;

    const rows = await adminRest('telegram_schedules?select=*&enabled=eq.true&order=local_time.asc&limit=100');
    const schedules = (Array.isArray(rows) ? rows : []) as ScheduleRecord[];
    const now = new Date();
    const due = schedules.map((schedule) => ({ schedule, runKey: scheduledRunKey(schedule, now) }))
      .filter((item): item is { schedule: ScheduleRecord; runKey: string } => Boolean(item.runKey));

    const results: Array<Record<string, unknown>> = [];
    for (const item of due) {
      try {
        const run = await enqueueSchedule(item.schedule, 'schedule', item.runKey);
        results.push({ scheduleId: item.schedule.id, run: run || null, duplicateTick: !run });
      } catch (error: any) {
        results.push({ scheduleId: item.schedule.id, error: error?.message || 'Scheduled run failed.', run: error?.run || null });
      }
    }

    const generation = await processGenerationQueue(3);
    const delivery = await publishDuePosts(20);
    return json({ ok: true, checked: schedules.length, due: due.length, results, generation, delivery });
  } catch (error: any) {
    console.error('telegram-scheduler error', error);
    return json({ error: error?.message || 'Telegram scheduler failed.' }, 500);
  }
});
