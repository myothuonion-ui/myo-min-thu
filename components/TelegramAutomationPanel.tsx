import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowPathIcon,
  CalendarDaysIcon,
  CheckCircleIcon,
  ClockIcon,
  EyeIcon,
  EyeSlashIcon,
  KeyIcon,
  PaperAirplaneIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/solid';
import { getProviderSettings, onAppSettingsChanged } from '../services/appSettingsService';
import {
  TELEGRAM_QUESTION_TYPES,
  cloneChapterPlan,
  createDefaultChapterPlan,
  createDefaultTelegramSchedule,
  deleteTelegramSchedule,
  disconnectTelegramConnection,
  getTelegramAutomationDashboard,
  runTelegramScheduleNow,
  saveTelegramConnection,
  saveTelegramSchedule,
  setTelegramPostDesign,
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

const strategyLabels: Record<TelegramSchedule['chapterStrategy'], string> = {
  all: 'All selected chapters',
  sequential: 'Sequential rotation',
  random: 'Random chapters',
};

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100';

function planQuestionCount(plan: TelegramChapterPlan) {
  return plan.mode === 'smart'
    ? plan.totalCount
    : TELEGRAM_QUESTION_TYPES.reduce((sum, type) => sum + Number(plan.counts[type] || 0), 0);
}

function scheduleQuestionCount(schedule: TelegramSchedule) {
  return schedule.chapterPlans.reduce((total, plan) => total + planQuestionCount(plan), 0);
}

function runSummary(run: TelegramAutomationDashboard['recentRuns'][number]) {
  return `${run.publishedCount}/${run.requestedCount} sent${run.duplicateCount ? ` · ${run.duplicateCount} duplicate` : ''}`;
}

function positiveInteger(value: unknown, fallback = 1) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(1, Math.round(number)) : fallback;
}

// Keep the editable string while focused so clearing 0 or 1 never puts it
// straight back in front of the next number the user types.
function EditableNumberInput({ value, onChange, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  const [text, setText] = useState(String(value ?? ''));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setText(String(value ?? '')); }, [value, focused]);
  return <input {...props} type="text" inputMode="numeric" value={text}
    onFocus={() => setFocused(true)}
    onChange={(event) => {
      const next = event.target.value.replace(/[^0-9]/g, '');
      setText(next);
      if (next) { event.target.value = next; onChange?.(event); }
    }}
    onBlur={() => {
      const number = Math.min(Number(props.max ?? Infinity), Math.max(Number(props.min ?? 0), Number(text || props.min || 0)));
      onChange?.({ target: { value: String(number) } } as React.ChangeEvent<HTMLInputElement>);
      setText(String(number));
      setFocused(false);
    }} />;
}

export const TelegramAutomationPanel: React.FC = () => {
  const [dashboard, setDashboard] = useState<TelegramAutomationDashboard | null>(null);
  const [draft, setDraft] = useState<TelegramSchedule>(createDefaultTelegramSchedule());
  const [bulkPlan, setBulkPlan] = useState<TelegramChapterPlan>(createDefaultChapterPlan(1));
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [rangeFrom, setRangeFrom] = useState('1');
  const [rangeTo, setRangeTo] = useState('5');
  const [connectionName, setConnectionName] = useState('My EPS Channel');
  const [botToken, setBotToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [showBotToken, setShowBotToken] = useState(false);
  const [geminiAvailable, setGeminiAvailable] = useState(Boolean(getProviderSettings().geminiApiKey));
  const [nvidiaAvailable, setNvidiaAvailable] = useState(Boolean(getProviderSettings().glmApiKey));

  const refresh = useCallback(async (selectId?: string) => {
    setBusy('refresh');
    setMessage(null);
    try {
      const next = await getTelegramAutomationDashboard();
      setDashboard(next);
      if (next.connection?.name) setConnectionName(next.connection.name);
      const selected = next.schedules.find((item) => item.id === selectId);
      if (selected) setDraft(selected);
    } catch (error: any) {
      setMessage(error?.message || 'Unable to load Telegram automation.');
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      void getTelegramAutomationDashboard().then(setDashboard).catch(() => undefined);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => onAppSettingsChanged(() => {
    setGeminiAvailable(Boolean(getProviderSettings().geminiApiKey));
    setNvidiaAvailable(Boolean(getProviderSettings().glmApiKey));
  }), []);

  const totalQuestions = useMemo(() => scheduleQuestionCount(draft), [draft]);
  const chaptersThisRun = draft.chapterStrategy === 'all'
    ? draft.chapterPlans.length
    : Math.min(draft.chapterPlans.length, positiveInteger(draft.chaptersPerRun));
  const postTimes = draft.postTimes?.length ? draft.postTimes : [draft.localTime];
  const postsThisRun = draft.maxPostsPerRun == null
    ? totalQuestions
    : Math.min(totalQuestions, positiveInteger(draft.maxPostsPerRun));
  const recentRunBySchedule = useMemo(() => {
    const map = new Map<string, TelegramAutomationDashboard['recentRuns'][number]>();
    for (const run of dashboard?.recentRuns || []) if (!map.has(run.scheduleId)) map.set(run.scheduleId, run);
    return map;
  }, [dashboard]);
  const visiblePosts = useMemo(() => {
    const currentRun = draft.id ? recentRunBySchedule.get(draft.id) : null;
    return (dashboard?.queuedPosts || []).filter((item) => item.runId === currentRun?.id).slice(0, 50);
  }, [dashboard, draft.id, recentRunBySchedule]);

  const changePostDesign = async (id: number, outputMode: 'quiz' | 'template') => {
    setBusy(`design:${id}`);
    try {
      await setTelegramPostDesign(id, outputMode);
      await refresh(draft.id);
      setMessage('Queued post design updated.');
    } catch (error: any) {
      setMessage(error?.message || 'Could not change the post design.');
    } finally { setBusy(null); }
  };

  const updatePlan = (index: number, updater: (plan: TelegramChapterPlan) => TelegramChapterPlan) => {
    setDraft((current) => ({
      ...current,
      chapterPlans: current.chapterPlans.map((plan, planIndex) => planIndex === index ? updater(plan) : plan),
    }));
  };

  const updateBulkPlan = (updater: (plan: TelegramChapterPlan) => TelegramChapterPlan) => {
    setBulkPlan((current) => updater(current));
  };

  const addRange = (all = false) => {
    const rawFrom = all ? 1 : Number.parseInt(rangeFrom, 10);
    const rawTo = all ? 60 : Number.parseInt(rangeTo, 10);
    if (!Number.isInteger(rawFrom) || !Number.isInteger(rawTo)) {
      setMessage('Enter chapter numbers from 1 to 60.');
      return;
    }
    const start = Math.max(1, Math.min(60, Math.min(rawFrom, rawTo)));
    const end = Math.max(1, Math.min(60, Math.max(rawFrom, rawTo)));
    setRangeFrom(String(start));
    setRangeTo(String(end));
    setDraft((current) => {
      const existing = new Map<number, TelegramChapterPlan>(current.chapterPlans.map((plan) => [plan.chapter, plan]));
      for (let chapter = start; chapter <= end; chapter += 1) {
        if (!existing.has(chapter)) existing.set(chapter, cloneChapterPlan(bulkPlan, chapter));
      }
      const chapterPlans = [...existing.values()].sort((a, b) => a.chapter - b.chapter);
      return { ...current, chapterPlans };
    });
    setMessage(all ? 'Selected all 60 chapters.' : `Added Chapters ${start}–${end}. Existing chapter settings were kept.`);
  };

  const applyTemplateToAll = () => {
    const chapterCount = draft.chapterPlans.length;
    setDraft((current) => ({
      ...current,
      chapterPlans: current.chapterPlans.map((plan) => cloneChapterPlan(bulkPlan, plan.chapter)),
    }));
    setMessage(`Applied the ${planQuestionCount(bulkPlan)}-question template to all ${chapterCount} selected chapter(s). Press Save schedule to keep it.`);
  };

  const updatePostTime = (index: number, value: string) => {
    setDraft((current) => {
      const times = [...(current.postTimes?.length ? current.postTimes : [current.localTime])];
      times[index] = value;
      return { ...current, postTimes: times, localTime: times[0] || current.localTime };
    });
  };

  const addPostTime = () => {
    setDraft((current) => {
      const times = [...(current.postTimes?.length ? current.postTimes : [current.localTime])];
      const last = times[times.length - 1] || '20:00';
      const [hour, minute] = last.split(':').map(Number);
      const next = `${String((hour + 1) % 24).padStart(2, '0')}:${String(minute || 0).padStart(2, '0')}`;
      return { ...current, postTimes: [...times, next] };
    });
  };

  const removePostTime = (index: number) => {
    setDraft((current) => {
      const times = (current.postTimes?.length ? current.postTimes : [current.localTime]).filter((_, item) => item !== index);
      const nextTimes = times.length ? times : ['20:00'];
      return { ...current, postTimes: nextTimes, localTime: nextTimes[0] };
    });
  };

  const connect = async () => {
    const { geminiApiKey, glmApiKey: nvidiaApiKey, nvidiaModel } = getProviderSettings();
    if (!dashboard?.connection && !botToken.trim()) {
      setMessage('Enter the Bot Token from BotFather.');
      return;
    }
    if (!dashboard?.connection && !chatId.trim()) {
      setMessage('Enter a Telegram channel @username or -100… channel ID.');
      return;
    }
    if (!dashboard?.connection?.geminiReady && !geminiApiKey) {
      setMessage('Save your Gemini API key in the API Keys tab first. Telegram reuses that key.');
      return;
    }
    if (!dashboard?.connection?.nvidiaReady && !nvidiaApiKey) {
      setMessage('Save your NVIDIA API key in API Keys first. It is needed for the independent question review.');
      return;
    }
    setBusy('connect');
    setMessage('Checking the channel, Gemini key, and NVIDIA reviewer…');
    try {
      const next = await saveTelegramConnection({
        name: connectionName,
        botToken,
        chatId,
        geminiApiKey,
        nvidiaApiKey,
        nvidiaModel,
      });
      setDashboard(next);
      setBotToken('');
      setChatId('');
      setShowBotToken(false);
      setMessage('Connection saved securely. A test message was sent to the Telegram channel.');
    } catch (error: any) {
      setMessage(error?.message || 'Telegram connection failed.');
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async () => {
    if (!window.confirm('Disconnect Telegram? Existing schedules will be turned off, but their history will stay.')) return;
    setBusy('disconnect');
    setMessage(null);
    try {
      await disconnectTelegramConnection();
      setDraft((current) => ({ ...current, enabled: false }));
      await refresh(draft.id);
      setMessage('Telegram disconnected. Existing schedules were turned off.');
    } catch (error: any) {
      setMessage(error?.message || 'Telegram disconnect failed.');
    } finally {
      setBusy(null);
    }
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

  const addOneChapter = () => {
    const used = new Set(draft.chapterPlans.map((item) => item.chapter));
    const chapter = Array.from({ length: 60 }, (_, index) => index + 1).find((item) => !used.has(item));
    if (chapter) setDraft((current) => ({ ...current, chapterPlans: [...current.chapterPlans, cloneChapterPlan(bulkPlan, chapter)].sort((a, b) => a.chapter - b.chapter) }));
  };

  const connection = dashboard?.connection;

  return (
    <div className="space-y-5">
      <div className={`rounded-2xl border p-4 ${dashboard?.configured.ready ? 'border-emerald-200 bg-emerald-50' : 'border-sky-200 bg-sky-50'}`}>
        <div className="flex items-start gap-3">
          {dashboard?.configured.ready ? <CheckCircleIcon className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" /> : <PaperAirplaneIcon className="mt-0.5 h-6 w-6 shrink-0 text-sky-600" />}
          <div className="min-w-0 flex-1">
            <div className="font-black text-slate-950">{dashboard?.configured.ready ? 'Your Telegram connection is ready' : 'Connect your Telegram channel'}</div>
            <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-600">
              {dashboard?.configured.ready
                ? `${connection?.botUsername || 'Bot'} → ${connection?.destination || 'channel'}${connection?.channelTitle ? ` · ${connection.channelTitle}` : ''}`
                : 'Each signed-in user connects their own bot and channel. Credentials are encrypted in Supabase Vault.'}
            </div>
          </div>
          <button type="button" onClick={() => void refresh(draft.id)} disabled={busy === 'refresh'} className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 disabled:opacity-50" aria-label="Refresh Telegram status">
            <ArrowPathIcon className={`h-5 w-5 ${busy === 'refresh' ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="mt-4 space-y-3 rounded-2xl border border-white/80 bg-white/80 p-3">
          <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Connection name</span><input value={connectionName} maxLength={60} onChange={(event) => setConnectionName(event.target.value)} placeholder="My EPS Channel" className={inputClass} /></label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Bot Token</span>
            <div className="relative">
              <input type={showBotToken ? 'text' : 'password'} value={botToken} onChange={(event) => setBotToken(event.target.value)} placeholder={connection ? 'Leave blank to keep the current token' : 'Paste the token from BotFather'} className={`${inputClass} pr-11`} autoComplete="off" />
              <button type="button" onClick={() => setShowBotToken((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label={showBotToken ? 'Hide token' : 'Show token'}>{showBotToken ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}</button>
            </div>
          </label>
          <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Channel username or ID</span><input value={chatId} maxLength={128} onChange={(event) => setChatId(event.target.value)} placeholder={connection ? 'Leave blank to keep the current channel' : '@channelname or -100…'} className={inputClass} autoComplete="off" /></label>
          <div className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ${geminiAvailable || connection?.geminiReady ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
            <div><div className="text-xs font-black">Gemini API key</div><div className="text-[10px] font-semibold">{geminiAvailable ? 'Ready from API Keys settings' : connection?.geminiReady ? 'Encrypted server copy is ready' : 'Missing — add it in API Keys'}</div></div>
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('topik:open-settings', { detail: 'api' }))} className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[10px] font-black text-indigo-700"><KeyIcon className="h-4 w-4" /> API Keys</button>
          </div>
          <div className={`rounded-xl px-3 py-2.5 text-xs font-black ${nvidiaAvailable || connection?.nvidiaReady ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>NVIDIA reviewer: {nvidiaAvailable ? 'Ready from API Keys' : connection?.nvidiaReady ? 'Encrypted server copy is ready' : 'Missing — add it in API Keys'}</div>
          <button type="button" onClick={connect} disabled={busy === 'connect'} className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-xs font-extrabold text-white disabled:bg-slate-300"><CheckCircleIcon className="h-4 w-4" /> {busy === 'connect' ? 'Testing and saving…' : connection ? 'Test & update connection' : 'Test & save connection'}</button>
          <div className="text-[10px] font-semibold leading-relaxed text-slate-500">Add the bot as a Channel administrator. Gemini and NVIDIA keys are encrypted for closed-app generation and review.</div>
        </div>

        {dashboard?.configured.ready && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={testConnection} disabled={busy === 'test'} className="flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-extrabold text-white disabled:bg-slate-300"><PaperAirplaneIcon className="h-4 w-4" /> {busy === 'test' ? 'Sending…' : 'Send test'}</button>
            <button type="button" onClick={disconnect} disabled={busy === 'disconnect'} className="rounded-xl border border-rose-200 bg-white px-3 py-2.5 text-xs font-extrabold text-rose-700 disabled:opacity-50">Disconnect</button>
          </div>
        )}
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
                  <div className="mt-1 text-[11px] font-semibold text-slate-500">{(schedule.postTimes?.length ? schedule.postTimes : [schedule.localTime]).join(', ')} · {schedule.timezone} · {schedule.chapterPlans.length} selected</div>
                  <div className="mt-1 text-[10px] font-bold text-slate-500">{strategyLabels[schedule.chapterStrategy]}{schedule.chapterStrategy === 'all' ? '' : ` · ${schedule.chaptersPerRun}/run`}</div>
                  {run && <div className="mt-1 text-[10px] font-bold text-slate-500">Last: {run.status} · {runSummary(run)}</div>}
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => setDraft(createDefaultTelegramSchedule())} className="mt-2 flex items-center gap-1 text-xs font-extrabold text-sky-700"><PlusIcon className="h-4 w-4" /> New schedule</button>
        </div>
      )}

      {visiblePosts.length > 0 && <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="text-sm font-black text-slate-900">Generated post queue · latest run</div>
        <div className="mt-1 text-[11px] text-slate-500">Inspect the question and four choices. Change the design before its scheduled time.</div>
        <div className="mt-3 max-h-96 space-y-2 overflow-auto">{visiblePosts.map((post) => <details key={post.id} className="rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer text-xs font-bold text-slate-800">Chapter {post.chapter} · {typeLabels[post.type]} · {post.publishAt ? new Intl.DateTimeFormat('en-GB', { timeZone: draft.timezone, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(post.publishAt)) : 'No time'} · {post.status}</summary>
          <div className="mt-2 whitespace-pre-wrap text-xs text-slate-700">{post.questionText || 'Question is still being generated.'}</div>
          <ol className="mt-2 list-inside list-decimal text-xs text-slate-600">{post.options.map((option, index) => <li key={index}>{option}</li>)}</ol>
          {post.error && <div className="mt-2 text-xs text-rose-700">{post.error}</div>}
          <select aria-label={`Post ${post.id} design`} value={post.outputMode} disabled={post.status !== 'queued' || busy === `design:${post.id}`} onChange={(event) => void changePostDesign(post.id, event.target.value as 'quiz' | 'template')} className={`${inputClass} mt-2`}><option value="quiz">Telegram quiz</option><option value="template" disabled={post.type === 'listening'}>My built-in card</option></select>
        </details>)}</div>
      </div>}

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2 text-base font-black text-slate-950"><CalendarDaysIcon className="h-5 w-5 text-sky-600" /> Schedule</div>
        <label className="mt-3 block"><span className="mb-1 block text-xs font-extrabold text-slate-600">Schedule name</span><input value={draft.name} maxLength={80} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} className={inputClass} /></label>
        <label className="mt-3 block"><span className="mb-1 block text-xs font-extrabold text-slate-600">Timezone</span><select value={draft.timezone} onChange={(event) => setDraft((current) => ({ ...current, timezone: event.target.value as TelegramSchedule['timezone'] }))} className={inputClass}><option value="Asia/Seoul">Korea · Seoul</option><option value="Asia/Yangon">Myanmar · Yangon</option><option value="UTC">UTC</option></select></label>
        <div className="mt-3">
          <div className="mb-1 text-xs font-extrabold text-slate-600">Daily start times</div>
          <div className="space-y-2">{postTimes.map((time, index) => <div key={index} className="flex gap-2"><input type="time" value={time} onChange={(event) => updatePostTime(index, event.target.value)} className={inputClass} /><button type="button" onClick={() => removePostTime(index)} disabled={postTimes.length === 1} aria-label={`Remove ${time}`} className="rounded-xl border border-rose-200 bg-white px-3 text-rose-600 disabled:opacity-30"><TrashIcon className="h-5 w-5" /></button></div>)}</div>
          <button type="button" onClick={addPostTime} className="mt-2 flex items-center gap-1 text-xs font-extrabold text-sky-700"><PlusIcon className="h-4 w-4" /> Add another time</button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label><span className="mb-1 block text-xs font-extrabold text-slate-600">Posts after each start</span><select value={draft.maxPostsPerRun == null ? 'unlimited' : 'custom'} onChange={(event) => setDraft((current) => ({ ...current, maxPostsPerRun: event.target.value === 'unlimited' ? null : (current.maxPostsPerRun || 10) }))} className={inputClass}><option value="unlimited">Unlimited · all planned</option><option value="custom">Custom limit</option></select></label>
          <label><span className="mb-1 block text-xs font-extrabold text-slate-600">Gap between posts</span><div className="flex items-center gap-2"><EditableNumberInput type="number" min={0} max={1440} inputMode="numeric" value={draft.postIntervalMinutes} onChange={(event) => setDraft((current) => ({ ...current, postIntervalMinutes: Math.max(0, Number(event.target.value) || 0) }))} className={inputClass} /><span className="text-xs font-bold text-slate-500">min</span></div></label>
        </div>
        {draft.maxPostsPerRun != null && <label className="mt-2 block"><span className="mb-1 block text-xs font-extrabold text-slate-600">Maximum posts after each start</span><EditableNumberInput type="number" min={1} max={10000} inputMode="numeric" value={draft.maxPostsPerRun} onChange={(event) => setDraft((current) => ({ ...current, maxPostsPerRun: positiveInteger(event.target.value, 10) }))} className={inputClass} /></label>}
        <div className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-[11px] font-semibold text-sky-800">{postsThisRun} post(s) will be queued after each start, with a {draft.postIntervalMinutes}-minute gap.</div>
        <div className="mt-3 grid grid-cols-7 gap-1">{dayChoices.map(([day, label]) => <button key={day} type="button" onClick={() => setDraft((current) => ({ ...current, daysOfWeek: current.daysOfWeek.includes(day) ? current.daysOfWeek.filter((item) => item !== day) : [...current.daysOfWeek, day] }))} className={`rounded-lg py-2 text-[10px] font-black ${draft.daysOfWeek.includes(day) ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{label}</button>)}</div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label><span className="mb-1 block text-xs font-extrabold text-slate-600">Difficulty</span><select value={draft.difficulty} onChange={(event) => setDraft((current) => ({ ...current, difficulty: event.target.value as TelegramSchedule['difficulty'] }))} className={inputClass}><option value="mixed">Mixed</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
          <label><span className="mb-1 block text-xs font-extrabold text-slate-600">Caption style</span><select value={draft.captionStyle} onChange={(event) => setDraft((current) => ({ ...current, captionStyle: event.target.value as TelegramSchedule['captionStyle'] }))} className={inputClass}><option value="mixed">Mixed</option><option value="friendly">Friendly</option><option value="exam">Exam</option><option value="challenge">Challenge</option></select></label>
        </div>
        <label className="mt-3 block"><span className="mb-1 block text-xs font-extrabold text-slate-600">Telegram post design</span><select value={draft.outputMode || 'quiz'} onChange={(event) => setDraft((current) => ({ ...current, outputMode: event.target.value as TelegramSchedule['outputMode'] }))} className={inputClass}><option value="quiz">Telegram quiz · tap an answer</option><option value="template">My built-in question card · four choices in the image</option><option value="auto">Auto · choose one design per question</option></select></label>
        <div className="mt-1 text-[11px] font-semibold text-slate-500">One question makes one post. The card image keeps its four choices; no duplicate poll is added.</div>
        <label className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-3"><span><span className="block text-sm font-black text-slate-800">Automation enabled</span><span className="block text-[11px] font-semibold text-slate-500">Runs on selected days while the app is closed.</span></span><input type="checkbox" checked={draft.enabled} onChange={(event) => setDraft((current) => ({ ...current, enabled: event.target.checked }))} className="h-5 w-5 accent-sky-600" /></label>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-start justify-between gap-3"><div><div className="text-base font-black text-slate-950">1. Select chapters</div><div className="text-[11px] font-semibold text-slate-500">Choose one chapter, a range, or all Chapters 1–60.</div></div><div className="rounded-full bg-sky-100 px-3 py-1 text-xs font-black text-sky-700">{draft.chapterPlans.length} selected</div></div>
        <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
          <label><span className="mb-1 block text-[10px] font-black uppercase text-slate-500">From chapter</span><input type="text" inputMode="numeric" pattern="[0-9]*" value={rangeFrom} onFocus={(event) => event.currentTarget.select()} onChange={(event) => setRangeFrom(event.target.value.replace(/\D/g, '').slice(0, 2))} className={inputClass} /></label>
          <label><span className="mb-1 block text-[10px] font-black uppercase text-slate-500">To chapter</span><input type="text" inputMode="numeric" pattern="[0-9]*" value={rangeTo} onFocus={(event) => event.currentTarget.select()} onChange={(event) => setRangeTo(event.target.value.replace(/\D/g, '').slice(0, 2))} className={inputClass} /></label>
          <button type="button" onClick={() => addRange()} className="mt-5 rounded-xl bg-slate-900 px-3 text-xs font-extrabold text-white">Use range</button>
        </div>
        <div className="mt-2 flex gap-2"><button type="button" onClick={addOneChapter} className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-extrabold text-slate-700"><PlusIcon className="h-4 w-4" /> Add one</button><button type="button" onClick={() => addRange(true)} className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-extrabold text-slate-700">Select all 1–60</button></div>

        <div className="mt-4 rounded-2xl bg-slate-50 p-3">
          <div className="text-sm font-black text-slate-900">2. Chapters used each run</div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <label><span className="mb-1 block text-[10px] font-black uppercase text-slate-500">Order</span><select value={draft.chapterStrategy} onChange={(event) => setDraft((current) => ({ ...current, chapterStrategy: event.target.value as TelegramSchedule['chapterStrategy'] }))} className={inputClass}><option value="sequential">Sequential rotation</option><option value="random">Random chapters</option><option value="all">All selected every run</option></select></label>
            <label className={draft.chapterStrategy === 'all' ? 'opacity-50' : ''}><span className="mb-1 block text-[10px] font-black uppercase text-slate-500">Chapters per run</span><EditableNumberInput type="number" min={1} max={60} disabled={draft.chapterStrategy === 'all'} value={draft.chaptersPerRun} onChange={(event) => setDraft((current) => ({ ...current, chaptersPerRun: positiveInteger(event.target.value) }))} className={inputClass} /></label>
          </div>
          <div className="mt-2 text-[11px] font-semibold text-slate-600">Next run uses <b>{chaptersThisRun}</b> chapter(s). Sequential continues from the next chapter on the following run; Random chooses a new set.</div>
        </div>

        <div className="mt-4 rounded-2xl border border-sky-100 bg-sky-50 p-3">
          <div className="flex items-center justify-between gap-2"><div><div className="text-sm font-black text-slate-900">3. Question template</div><div className="text-[10px] font-semibold text-slate-500">New chapters use this plan. Apply it to all, then customize any chapter below.</div></div><div className="rounded-full bg-white px-2.5 py-1 text-[10px] font-black text-sky-700">{planQuestionCount(bulkPlan)} Q/chapter</div></div>
          <label className="mt-2 block"><span className="mb-1 block text-[10px] font-black uppercase text-slate-500">Generation mode</span><select value={bulkPlan.mode} onChange={(event) => updateBulkPlan((current) => ({ ...current, mode: event.target.value as TelegramChapterPlan['mode'] }))} className={inputClass}><option value="fixed">Fixed counts</option><option value="smart">Smart full chapter</option></select></label>
          {bulkPlan.mode === 'fixed' ? (
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">{TELEGRAM_QUESTION_TYPES.map((type) => <label key={type}><span className="mb-1 block text-[10px] font-black text-slate-500">{typeLabels[type]}</span><EditableNumberInput type="number" min={0} max={100} value={bulkPlan.counts[type]} onChange={(event) => updateBulkPlan((current) => ({ ...current, counts: { ...current.counts, [type]: Math.max(0, Number(event.target.value) || 0) } }))} className={inputClass} /></label>)}</div>
          ) : (
            <div className="mt-2"><label><span className="mb-1 block text-[10px] font-black text-slate-500">Questions per chapter after full scan</span><EditableNumberInput type="number" min={1} max={100} value={bulkPlan.totalCount} onChange={(event) => updateBulkPlan((current) => ({ ...current, totalCount: positiveInteger(event.target.value) }))} className={inputClass} /></label><div className="mt-2 flex flex-wrap gap-1.5">{TELEGRAM_QUESTION_TYPES.map((type) => <button key={type} type="button" onClick={() => updateBulkPlan((current) => ({ ...current, allowedTypes: current.allowedTypes.includes(type) ? current.allowedTypes.filter((item) => item !== type) : [...current.allowedTypes, type] }))} className={`rounded-full px-3 py-1.5 text-[10px] font-black ${bulkPlan.allowedTypes.includes(type) ? 'bg-sky-600 text-white' : 'bg-white text-slate-500'}`}>{typeLabels[type]}</button>)}</div></div>
          )}
          <button type="button" onClick={applyTemplateToAll} disabled={!draft.chapterPlans.length} className="mt-3 w-full rounded-xl bg-sky-600 px-3 py-2.5 text-xs font-extrabold text-white disabled:bg-slate-300">Apply template to all selected chapters</button>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2"><div><div className="text-sm font-black text-slate-900">4. Individual chapter overrides</div><div className="text-[10px] font-semibold text-slate-500">Optional — open a chapter only when it needs different counts.</div></div><div className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-black text-indigo-700">{totalQuestions} Q selected</div></div>
        <div className="mt-3 space-y-3">
          {draft.chapterPlans.map((plan, index) => {
            const used = new Set(draft.chapterPlans.filter((_, item) => item !== index).map((item) => item.chapter));
            return (
              <details key={`${plan.chapter}-${index}`} open={draft.chapterPlans.length <= 3} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <summary className="cursor-pointer list-none"><div className="flex items-center justify-between gap-2"><span className="font-black text-slate-900">Chapter {plan.chapter}</span><span className="text-xs font-bold text-slate-500">{plan.mode === 'smart' ? `Smart · ${plan.totalCount} Q` : `Fixed · ${planQuestionCount(plan)} Q`}</span></div></summary>
                <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
                  <label><span className="mb-1 block text-[10px] font-black uppercase text-slate-500">Chapter</span><select value={plan.chapter} onChange={(event) => updatePlan(index, (current) => ({ ...current, chapter: Number(event.target.value) }))} className={inputClass}>{Array.from({ length: 60 }, (_, item) => item + 1).filter((chapter) => chapter === plan.chapter || !used.has(chapter)).map((chapter) => <option key={chapter} value={chapter}>Chapter {chapter}</option>)}</select></label>
                  <label><span className="mb-1 block text-[10px] font-black uppercase text-slate-500">Mode</span><select value={plan.mode} onChange={(event) => updatePlan(index, (current) => ({ ...current, mode: event.target.value as TelegramChapterPlan['mode'] }))} className={inputClass}><option value="fixed">Fixed counts</option><option value="smart">Smart full chapter</option></select></label>
                  <button type="button" aria-label={`Remove chapter ${plan.chapter}`} onClick={() => setDraft((current) => ({ ...current, chapterPlans: current.chapterPlans.filter((_, item) => item !== index) }))} className="mt-5 rounded-xl border border-rose-200 bg-white p-2.5 text-rose-600"><TrashIcon className="h-5 w-5" /></button>
                </div>
                {plan.mode === 'fixed' ? (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">{TELEGRAM_QUESTION_TYPES.map((type) => <label key={type}><span className="mb-1 block text-[10px] font-black text-slate-500">{typeLabels[type]}</span><EditableNumberInput type="number" min={0} max={100} value={plan.counts[type]} onChange={(event) => updatePlan(index, (current) => ({ ...current, counts: { ...current.counts, [type]: Math.max(0, Number(event.target.value) || 0) } }))} className={inputClass} /></label>)}</div>
                ) : (
                  <div className="mt-3"><label><span className="mb-1 block text-[10px] font-black text-slate-500">Questions after full chapter scan</span><EditableNumberInput type="number" min={1} max={100} value={plan.totalCount} onChange={(event) => updatePlan(index, (current) => ({ ...current, totalCount: positiveInteger(event.target.value) }))} className={inputClass} /></label><div className="mt-2 flex flex-wrap gap-1.5">{TELEGRAM_QUESTION_TYPES.map((type) => <button key={type} type="button" onClick={() => updatePlan(index, (current) => ({ ...current, allowedTypes: current.allowedTypes.includes(type) ? current.allowedTypes.filter((item) => item !== type) : [...current.allowedTypes, type] }))} className={`rounded-full px-3 py-1.5 text-[10px] font-black ${plan.allowedTypes.includes(type) ? 'bg-sky-600 text-white' : 'bg-white text-slate-500'}`}>{typeLabels[type]}</button>)}</div></div>
                )}
              </details>
            );
          })}
        </div>
        <div className="mt-3 rounded-xl bg-indigo-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-indigo-800">There is no 60-question global cap. “60” refers only to the available textbook chapters.</div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={save} disabled={busy === 'save' || totalQuestions < 1 || draft.chapterPlans.length < 1 || draft.daysOfWeek.length < 1} className="rounded-xl bg-slate-950 px-4 py-3 text-sm font-extrabold text-white disabled:bg-slate-300">{busy === 'save' ? 'Saving…' : 'Save schedule'}</button>
        <button type="button" onClick={() => void runNow(draft.id)} disabled={!draft.id || !dashboard?.configured.ready || busy === `run:${draft.id}`} className="flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-sm font-extrabold text-white disabled:bg-slate-300"><PlayIcon className="h-4 w-4" /> {busy === `run:${draft.id}` ? 'Running…' : 'Run now'}</button>
      </div>
      {draft.id && <button type="button" onClick={() => void removeSchedule(draft.id)} disabled={busy === `delete:${draft.id}`} className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-xs font-extrabold text-rose-700"><TrashIcon className="h-4 w-4" /> Delete schedule</button>}
      {message && <div className={`rounded-xl p-3 text-xs font-bold leading-relaxed ${/fail|error|required|unable|missing|enter|first/i.test(message) ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{message}</div>}
      <div className="flex items-start gap-2 rounded-xl bg-slate-100 p-3 text-[11px] font-semibold leading-relaxed text-slate-600"><ClockIcon className="mt-0.5 h-4 w-4 shrink-0" /> Scheduled times follow the chosen timezone. Duplicate questions are skipped, and every run records sent, skipped, and failed counts.</div>
    </div>
  );
};
