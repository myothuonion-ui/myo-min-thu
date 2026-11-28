import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  adminRest,
  corsHeaders,
  enqueueSchedule,
  json,
  processGenerationQueue,
  publishDuePosts,
  requireSchedulerSecret,
  upcomingRuns,
  type ScheduleRecord,
} from '../_shared/telegram-automation.ts';
import { defaultStudioSettings } from '../_shared/studio-layout.ts';
import { renderStudioCardPngs } from '../_shared/telegram-card.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  try {
    const authError = await requireSchedulerSecret(req);
    if (authError) return authError;
    const body = await req.json().catch(() => ({}));
    // Operator-only renderer probe: fixed content, no AI, storage or messages.
    if (body?.selfTest === 'studio-render') {
      const settings = defaultStudioSettings();
      settings.branding.logoText = 'မြန်မာ ကိုရီးယားစာ လေ့လာရေး';
      const images = await renderStudioCardPngs(1, {
        type: 'blank', title: '한국어 연습', question_text: '오늘은 일이 많아서 조금 (________).',
        options: ['바쁩니다','쉽니다','깨끗합니다','အဖြေရွေးစရာ နမူနာစာသား'].map((text,index) => ({ id: index + 1, text })),
      }, 1, settings);
      let binary = ''; for (const byte of images[0]) binary += String.fromCharCode(byte);
      return json({ ok: true, selfTest: 'studio-render', pages: images.length, bytes: images.map((image) => image.length), previewBase64: btoa(binary), externalSends: 0 });
    }

    const schedules: ScheduleRecord[] = [];
    for (let offset = 0; ; offset += 100) {
      const rows = await adminRest(`telegram_schedules?select=*&enabled=eq.true&order=id.asc&limit=100&offset=${offset}`);
      const page = (Array.isArray(rows) ? rows : []) as ScheduleRecord[];
      schedules.push(...page);
      if (page.length < 100) break;
    }
    const now = new Date();
    const due = schedules.flatMap((schedule) => upcomingRuns(schedule, now).map((slot) => ({ schedule, ...slot })));

    const results: Array<Record<string, unknown>> = [];
    for (const item of due) {
      try {
        const run = await enqueueSchedule(item.schedule, 'schedule', item.runKey, item.startAt);
        results.push({ scheduleId: item.schedule.id, run: run || null, duplicateTick: !run });
      } catch (error: any) {
        results.push({ scheduleId: item.schedule.id, error: error?.message || 'Scheduled run failed.', run: error?.run || null });
      }
    }

    const delivery = await publishDuePosts(20);
    const generation = await processGenerationQueue(1);
    const followUpDelivery = generation.processed > 0 ? await publishDuePosts(20) : { processed: 0, runIds: [] };
    return json({ ok: true, checked: schedules.length, due: due.length, results, generation, delivery, followUpDelivery });
  } catch (error: any) {
    console.error('telegram-scheduler error', error);
    return json({ error: error?.message || 'Telegram scheduler failed.' }, 500);
  }
});

