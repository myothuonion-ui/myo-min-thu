import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowPathIcon,
  CalendarDaysIcon,
  CheckCircleIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  PaperAirplaneIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/solid';
import {
  TELEGRAM_QUESTION_TYPES,
  createDefaultChapterPlan,
  createDefaultTelegramSchedule,
  deleteTelegramSchedule,
  getTelegramAutomationDashboard,
  runTelegramScheduleNow,
  saveTelegramSchedule,
  sendTelegramTest,
  type TelegramAutomationDashboard,
  type TelegramChapterPlan,
  type TelegramQuestionType,
  type TelegramSchedule,
} from '../services/telegramAutomationService';

const dayChoices = [
  [1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun'],
] as const;

const typeLabels: Record<TelegramQuestionType, string> = {
  vocab: 'Vocabulary',
  grammar: 'Grammar',
  blank: 'Blank Q',
  reading: 'Reading Q',
  listening: 'Listening',
};

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100';

function scheduleQuestionCount(schedule: TelegramSchedule) {
  return schedule.chapterPlans.reduce((total, plan) => total + (
    plan.mode === 'smart'
      ? plan.totalCount
      : TELEGRAM_QUESTION_TYPES.reduce((sum, type) => sum + Number(plan.counts[type] || 0), 0)
  ), 0);
}

function runSummary(run: TelegramAutomationDashboard['recentRuns'][number]) {
  return `${run.publishedCount}/${run.requestedCount} sent${run.duplicateCount ? ` · ${run.duplicateCount} duplicate` : ''}`;
}

export const TelegramAutomationPanel: React.FC = () => {
  const [dashboard, setDashboard] = useState<TelegramAutomationDashboard | null>(null);
  const [draft, setDraft] = useState<TelegramSchedule>(createDefaultTelegramSchedule());
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [rangeFrom, setRangeFrom] = useState(1);
  const [rangeTo, setRangeTo] = useState(5);

  const refresh = useCallback(async (selectId?: string) => {
    setBusy('refresh');
    setMessage(null);
    try {
      const next = await getTelegramAutomationDashboard();
      setDashboard(next);
      const selected = next.schedules.find((item) => item.id === selectId);
      if (selected) setDraft(selected);
    } catch (error: any) {
      setMessage(error?.message || 'Unable to load Telegram automation.');
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const totalQuestions = useMemo(() => scheduleQuestionCount(draft), [draft]);
  const recentRunBySchedule = useMemo(() => {
    const map = new Map<string, TelegramAutomationDashboard['recentRuns'][number]>();
    for (const run of dashboard?.recentRuns || []) if (!map.has(run.scheduleId)) map.set(run.scheduleId, run);
    return map;
  }, [dashboard]);

  const updatePlan = (index: number, updater: (plan: TelegramChapterPlan) => TelegramChapterPlan) => {
    setDraft((current) => ({
      ...current,
      chapterPlans: current.chapterPlans.map((plan, planIndex) => planIndex === index ? updater(plan) : plan),
    }));
  };

  const addRange = (all = false) => {
    const start = all ? 1 : Math.min(rangeFrom, rangeTo);
    const end = all ? 60 : Math.max(rangeFrom, rangeTo);
    setDraft((current) => {
      const byChapter = new Map<number, TelegramChapterPlan>(current.chapterPlans.map((plan) => [plan.chapter, plan]));
      for (let chapter = Math.max(1, start); chapter <= Math.min(60, end); chapter += 1) {
        if (!byChapter.has(chapter)) {
          byChapter.set(chapter, { ...createDefaultChapterPlan(chapter), mode: 'smart', totalCount: 1 });
        }
      }
      return { ...current, chapterPlans: [...byChapter.values()].sort((a, b) => a.chapter - b.chapter) };
    });
  };

  const save = async () => {
    setBusy('save');
    setMessage(null);
    try {
      const saved = await saveTelegramSchedule(draft);
      setDraft(saved);
      await refresh(saved.id);
      setMessage('Schedule saved. Supabase will run it even while the app is closed.');
    } catch (error: any) {
      setMessage(error?.message || 'Schedule save failed.');
    } finally {
      setBusy(null);
    }
  };

  const runNow = async (id?: string) => {
    if (!id) return;
    setBusy(`run:${id}`);
    setMessage('Generating and publishing the scheduled questions…');
    try {
      const run = await runTelegramScheduleNow(id);
      await refresh(id);
      setMessage(`Run ${run.status}: ${runSummary(run)}.`);
    } catch (error: any) {
      setMessage(error?.message || 'Manual run failed.');
    } finally {
      setBusy(null);
    }
  };

  const removeSchedule = async (id?: string) => {
    if (!id) return;
    setBusy(`delete:${id}`);
    setMessage(null);
    try {
      await deleteTelegramSchedule(id);
      setDraft(createDefaultTelegramSchedule());
      await refresh();
      setMessage('Schedule deleted.');
    } catch (error: any) {
      setMessage(error?.message || 'Schedule delete failed.');
    } finally {
      setBusy(null);
    }
  };

  const testConnection = async () => {
    setBusy('test');
    setMessage(null);
    try {
      setMessage(await sendTelegramTest());
    } catch (error: any) {
      setMessage(error?.message || 'Telegram test failed.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className={`rounded-2xl border p-4 ${dashboard?.configured.ready ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
        <div className="flex items-start gap-3">
          {dashboard?.configured.ready ? <CheckCircleIcon className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" /> : <ExclamationTriangleIcon className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />}
          <div className="min-w-0 flex-1">
            <div className="font-black text-slate-950">{dashboard?.configured.ready ? 'Telegram automation ready' : 'Server connection required'}</div>
            <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-600">
              {dashboard?.configured.ready
                ? `Bot and Gemini are connected${dashboard.destination ? ` · ${dashboard.destination}` : ''}.`
                : `Supabase needs ${dashboard?.configured.telegram ? '' : 'TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID'}${!dashboard?.configured.telegram && !dashboard?.configured.gemini ? ' and ' : ''}${dashboard?.configured.gemini ? '' : 'GEMINI_API_KEY'}. Tokens never enter the APK.`}
            </div>
          </div>
          <button type="button" onClick={() => void refresh(draft.id)} disabled={busy === 'refresh'} className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 disabled:opacity-50" aria-label="Refresh Telegram status">
            <ArrowPathIcon className={`h-5 w-5 ${busy === 'refresh' ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <button type="button" onClick={testConnection} disabled={!dashboard?.configured.telegram || busy === 'test'} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-extrabold text-white disabled:bg-slate-300">
          <PaperAirplaneIcon className="h-4 w-4" /> {busy === 'test' ? 'Sending…' : 'Send test message'}
        </button>
      </div>

      {(dashboard?.schedules.length || 0) > 0 && (
        <div>
          <div className="mb-2 text-xs font-black uppercase tracking-wider text-slate-500">Saved schedules</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {dashboard!.schedules.map((schedule) => {
              const run = schedule.id ? recentRunBySchedule.get(schedule.id) : undefined;
              return (
                <button key={schedule.id} type="button" onClick={() => setDraft(schedule)} className={`rounded-2xl border p-3 text-left ${draft.id === schedule.id ? 'border-sky-400 bg-sky-50' : 'border-slate-200 bg-white'}`}>
                  <div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-black text-slate-900">{schedule.name}</span><span className={`rounded-full px-2 py-1 text-[10px] font-black ${schedule.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{schedule.enabled ? 'ON' : 'OFF'}</span></div>
                  <div className="mt-1 text-[11px] font-semibold text-slate-500">{schedule.localTime} · {schedule.timezone} · {schedule.chapterPlans.length} chapter(s)</div>
                  {run && <div className="mt-1 text-[10px] font-bold text-slate-500">Last: {run.status} · {runSummary(run)}</div>}
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => setDraft(createDefaultTelegramSchedule())} className="mt-2 flex items-center gap-1 text-xs font-extrabold text-sky-700"><PlusIcon className="h-4 w-4" /> New schedule</button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2 text-base font-black text-slate-950"><CalendarDaysIcon className="h-5 w-5 text-sky-600" /> Schedule</div>
        <label className="mt-3 block">
          <span className="mb-1 block text-xs font-extrabold text-slate-600">Schedule name</span>
          <input value={draft.name} maxLength={80} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} className={inputClass} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label><span className="mb-1 block text-xs font-extrabold text-slate-600">Timezone</span><select value={draft.timezone} onChange={(event) => setDraft((current) => ({ ...current, timezone: event.target.value as TelegramSchedule['timezone'] }))} className={inputClass}><option value="Asia/Seoul">Korea · Seoul</option><option value="Asia/Yangon">Myanmar · Yangon</option><option value="UTC">UTC</option></select></label>
          <label><span className="mb-1 block text-xs font-extrabold text-slate-600">Post time</span><input type="time" value={draft.localTime} onChange={(event) => setDraft((current) => ({ ...current, localTime: event.target.value }))} className={inputClass} /></label>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1">
          {dayChoices.map(([day, label]) => <button key={day} type="button" onClick={() => setDraft((current) => ({ ...current, daysOfWeek: current.daysOfWeek.includes(day) ? current.daysOfWeek.filter((item) => item !== day) : [...current.daysOfWeek, day] }))} className={`rounded-lg py-2 text-[10px] font-black ${draft.daysOfWeek.includes(day) ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{label}</button>)}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label><span className="mb-1 block text-xs font-extrabold text-slate-600">Difficulty</span><select value={draft.difficulty} onChange={(event) => setDraft((current) => ({ ...current, difficulty: event.target.value as TelegramSchedule['difficulty'] }))} className={inputClass}><option value="mixed">Mixed</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
          <label><span className="mb-1 block text-xs font-extrabold text-slate-600">Caption style</span><select value={draft.captionStyle} onChange={(event) => setDraft((current) => ({ ...current, captionStyle: event.target.value as TelegramSchedule['captionStyle'] }))} className={inputClass}><option value="mixed">Mixed</option><option value="friendly">Friendly</option><option value="exam">Exam</option><option value="challenge">Challenge</option></select></label>
        </div>
        <label className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-3"><span><span className="block text-sm font-black text-slate-800">Automation enabled</span><span className="block text-[11px] font-semibold text-slate-500">Runs on the selected days while the app is closed.</span></span><input type="checkbox" checked={draft.enabled} onChange={(event) => setDraft((current) => ({ ...current, enabled: event.target.checked }))} className="h-5 w-5 accent-sky-600" /></label>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between gap-3"><div><div className="text-base font-black text-slate-950">Chapter plans</div><div className="text-[11px] font-semibold text-slate-500">Each chapter keeps its own mode and question counts.</div></div><div className={`rounded-full px-3 py-1 text-xs font-black ${totalQuestions > 60 ? 'bg-rose-100 text-rose-700' : 'bg-sky-100 text-sky-700'}`}>{totalQuestions}/60 Q</div></div>
        <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
          <input type="number" min={1} max={60} value={rangeFrom} onChange={(event) => setRangeFrom(Number(event.target.value))} className={inputClass} aria-label="Range start chapter" />
          <input type="number" min={1} max={60} value={rangeTo} onChange={(event) => setRangeTo(Number(event.target.value))} className={inputClass} aria-label="Range end chapter" />
          <button type="button" onClick={() => addRange()} className="rounded-xl bg-slate-900 px-3 text-xs font-extrabold text-white">Add range</button>
        </div>
        <div className="mt-2 flex gap-2"><button type="button" onClick={() => { const used = new Set(draft.chapterPlans.map((item) => item.chapter)); const chapter = Array.from({ length: 60 }, (_, index) => index + 1).find((item) => !used.has(item)); if (chapter) setDraft((current) => ({ ...current, chapterPlans: [...current.chapterPlans, createDefaultChapterPlan(chapter)].sort((a, b) => a.chapter - b.chapter) })); }} className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-extrabold text-slate-700"><PlusIcon className="h-4 w-4" /> Add chapter</button><button type="button" onClick={() => addRange(true)} className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-extrabold text-slate-700">Add all 1–60</button></div>

        <div className="mt-4 space-y-3">
          {draft.chapterPlans.map((plan, index) => (
            <details key={`${plan.chapter}-${index}`} open={draft.chapterPlans.length <= 3} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <summary className="cursor-pointer list-none"><div className="flex items-center justify-between gap-2"><span className="font-black text-slate-900">Chapter {plan.chapter}</span><span className="text-xs font-bold text-slate-500">{plan.mode === 'smart' ? `Smart · ${plan.totalCount} Q` : `Fixed · ${TELEGRAM_QUESTION_TYPES.reduce((sum, type) => sum + plan.counts[type], 0)} Q`}</span></div></summary>
              <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
                <label><span className="mb-1 block text-[10px] font-black uppercase text-slate-500">Chapter</span><select value={plan.chapter} onChange={(event) => updatePlan(index, (current) => ({ ...current, chapter: Number(event.target.value) }))} className={inputClass}>{Array.from({ length: 60 }, (_, item) => <option key={item + 1} value={item + 1}>Chapter {item + 1}</option>)}</select></label>
                <label><span className="mb-1 block text-[10px] font-black uppercase text-slate-500">Mode</span><select value={plan.mode} onChange={(event) => updatePlan(index, (current) => ({ ...current, mode: event.target.value as TelegramChapterPlan['mode'] }))} className={inputClass}><option value="fixed">Fixed counts</option><option value="smart">Smart full chapter</option></select></label>
                <button type="button" aria-label={`Remove chapter ${plan.chapter}`} onClick={() => setDraft((current) => ({ ...current, chapterPlans: current.chapterPlans.filter((_, item) => item !== index) }))} className="mt-5 rounded-xl border border-rose-200 bg-white p-2.5 text-rose-600"><TrashIcon className="h-5 w-5" /></button>
              </div>
              {plan.mode === 'fixed' ? (
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">{TELEGRAM_QUESTION_TYPES.map((type) => <label key={type}><span className="mb-1 block text-[10px] font-black text-slate-500">{typeLabels[type]}</span><input type="number" min={0} max={20} value={plan.counts[type]} onChange={(event) => updatePlan(index, (current) => ({ ...current, counts: { ...current.counts, [type]: Math.max(0, Number(event.target.value)) } }))} className={inputClass} /></label>)}</div>
              ) : (
                <div className="mt-3"><label><span className="mb-1 block text-[10px] font-black text-slate-500">Total questions after full chapter scan</span><input type="number" min={1} max={20} value={plan.totalCount} onChange={(event) => updatePlan(index, (current) => ({ ...current, totalCount: Math.max(1, Number(event.target.value)) }))} className={inputClass} /></label><div className="mt-2 flex flex-wrap gap-1.5">{TELEGRAM_QUESTION_TYPES.map((type) => <button key={type} type="button" onClick={() => updatePlan(index, (current) => ({ ...current, allowedTypes: current.allowedTypes.includes(type) ? current.allowedTypes.filter((item) => item !== type) : [...current.allowedTypes, type] }))} className={`rounded-full px-3 py-1.5 text-[10px] font-black ${plan.allowedTypes.includes(type) ? 'bg-sky-600 text-white' : 'bg-white text-slate-500'}`}>{typeLabels[type]}</button>)}</div></div>
              )}
            </details>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={save} disabled={busy === 'save' || totalQuestions < 1 || totalQuestions > 60 || draft.chapterPlans.length < 1 || draft.daysOfWeek.length < 1} className="rounded-xl bg-slate-950 px-4 py-3 text-sm font-extrabold text-white disabled:bg-slate-300">{busy === 'save' ? 'Saving…' : 'Save schedule'}</button>
        <button type="button" onClick={() => void runNow(draft.id)} disabled={!draft.id || !dashboard?.configured.ready || busy === `run:${draft.id}`} className="flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-sm font-extrabold text-white disabled:bg-slate-300"><PlayIcon className="h-4 w-4" /> {busy === `run:${draft.id}` ? 'Running…' : 'Run now'}</button>
      </div>
      {draft.id && <button type="button" onClick={() => void removeSchedule(draft.id)} disabled={busy === `delete:${draft.id}`} className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-xs font-extrabold text-rose-700"><TrashIcon className="h-4 w-4" /> Delete schedule</button>}
      {message && <div className={`rounded-xl p-3 text-xs font-bold leading-relaxed ${/fail|error|required|unable/i.test(message) ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{message}</div>}
      <div className="flex items-start gap-2 rounded-xl bg-slate-100 p-3 text-[11px] font-semibold leading-relaxed text-slate-600"><ClockIcon className="mt-0.5 h-4 w-4 shrink-0" /> Scheduled times follow the chosen timezone. Duplicate questions are skipped, and every run is recorded with sent, skipped, and failed counts.</div>
    </div>
  );
};
