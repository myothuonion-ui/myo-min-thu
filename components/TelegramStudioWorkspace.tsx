import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getTelegramAutomationDashboard, getSavedTelegramBotToken, saveStudioControls, pauseStudioSchedule, saveTelegramSchedule, publishStudioRun, editStudioPost, holdStudioPost, type TelegramAutomationDashboard } from '../services/telegramAutomationService';
import { TYPE_NAMES, normalizeStudioSettings } from '../supabase/functions/_shared/studio-layout';
import { TelegramAutomationPanel } from './TelegramAutomationPanel';
import { StudioCardPreview, TelegramStudioCardEditor } from './TelegramStudioCardEditor';
import { StudioSelect } from './StudioSelect';

type Post = TelegramAutomationDashboard['queuedPosts'][number];
const defaultControls = { paused: false, dailyLimit: 5, timezone: 'Asia/Seoul' };

export function localStudioTime(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
  const value = (key: string) => parts.find((part)=>part.type===key)?.value;
  return `${value('year')}-${value('month')}-${value('day')}T${value('hour')}:${value('minute')}`;
}
export function studioTimeToIso(local: string, timezone: string) {
  const offset = timezone === 'Asia/Seoul' ? '+09:00' : timezone === 'Asia/Yangon' ? '+06:30' : '+00:00';
  const date = new Date(`${local}:00${offset}`);
  if (!Number.isFinite(date.getTime())) throw new Error('Choose a valid publication date and time.');
  return date.toISOString();
}

export const TelegramStudioWorkspace: React.FC = () => {
  const [tab,setTab] = useState<'plans'|'queue'|'preview'|'channel'>(()=>getSavedTelegramBotToken() ? 'plans':'channel');
  const [data,setData] = useState<TelegramAutomationDashboard | null>(null);
  const [controls,setControls] = useState(defaultControls);
  const [controlsDirty,setControlsDirty] = useState(false);
  const [limitText,setLimitText] = useState('5');
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState('');
  const [edit,setEdit] = useState<Post | null>(null);
  const [peek,setPeek] = useState<Post | null>(null);
  const [runId,setRunId] = useState('');
  const [startAt,setStartAt] = useState(()=>localStudioTime(new Date(Date.now()+10*60_000),'Asia/Seoul'));
  const [interval,setIntervalText] = useState('5');
  const refresh = useCallback(async () => {
    try { setData(await getTelegramAutomationDashboard()); }
    catch(error:any) { setMessage(error.message); }
  },[]);
  useEffect(()=>{const changed=()=>void refresh();window.addEventListener('topik:telegram-connection-changed',changed);return()=>window.removeEventListener('topik:telegram-connection-changed',changed);},[refresh]);
  useEffect(()=>{void refresh();const timer=window.setInterval(()=>void refresh(),10_000);return()=>window.clearInterval(timer);},[refresh]);
  useEffect(()=>{if(data?.controls && !controlsDirty) {setControls(data.controls);setLimitText(String(data.controls.dailyLimit));}},[data?.controls,controlsDirty]);
  useEffect(()=>{setStartAt(localStudioTime(new Date(Date.now()+10*60_000),controls.timezone));},[controls.timezone]);
  const selectedRun = data?.recentRuns.find((run)=>run.id===runId);
  const eligibleRuns = useMemo(()=>data?.recentRuns.filter((run)=>data.queuedPosts.some((post)=>post.runId===run.id && ['draft','held','queued','editing'].includes(post.status)))||[],[data]);
  useEffect(()=>{if(!eligibleRuns.some((run)=>run.id===runId)) setRunId(eligibleRuns[0]?.id || '');},[eligibleRuns,runId]);
  const posts = (data?.queuedPosts || []).filter((post)=>post.runId===runId);
  const visible = tab==='preview' ? posts.filter((post)=>['draft','held','editing'].includes(post.status)) : posts.filter((post)=>['queued','sending','held','failed','published'].includes(post.status));
  const act = async (key: string, action:()=>Promise<void>, success: string) => {
    setBusy(key);setMessage('');
    try {await action();await refresh();setMessage(success);}
    catch(error:any){setMessage(error.message);}
    finally{setBusy('');}
  };
  const saveControls = async (pause?: boolean) => {
    const dailyLimit = Number(limitText);
    if(!Number.isInteger(dailyLimit)||dailyLimit<1||dailyLimit>10000){setMessage('Enter a daily limit from 1 to 10000.');return;}
    const next = {...controls,dailyLimit,...(pause==null?{}:{paused:pause})};
    await act('controls',async()=>{await saveStudioControls(next);setControls(next);setControlsDirty(false);},next.paused?'Studio paused. Generation and queued deliveries are stopped.':'Studio controls saved. Review held posts and choose their new times.');
  };
  const statusCount = (status:string)=>(data?.queuedPosts || []).filter((post)=>post.status===status).length;
  const canPublish = posts.some((post)=>['draft','held','queued'].includes(post.status)) && !posts.some((post)=>post.status==='editing'||post.status==='sending'||post.qaStatus==='rejected') && selectedRun?.status!=='running' && !controls.paused;
  return <div className="studio-workspace-page"><div className="telegram-studio w-full max-w-6xl space-y-5" aria-label="Telegram Studio">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="studio-eyebrow">AUTOMATION WORKSPACE</p><h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Telegram Studio</h1><p className="mt-2 text-sm text-slate-500">Clean Main Template &amp; Quiz Poll automation.</p></div><button type="button" className="studio-secondary" disabled={Boolean(busy)} onClick={()=>void refresh()}>Refresh</button></div>
    <details hidden={!data?.configured.telegram} className="studio-panel">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-slate-900">
        <span>{controls.paused ? 'Studio is paused · Controls' : `Daily limit (${controls.dailyLimit}/day) · ${statusCount('queued')} queued`}</span>
        <span className="text-xs font-bold text-[#256b53]">Controls &amp; Stats ▾</span>
      </summary>
      <div className="mt-3 grid grid-cols-3 gap-2"><div className="studio-stat"><b>{statusCount('draft')}</b><span>Preview drafts</span></div><div className="studio-stat"><b>{statusCount('queued')}</b><span>In queue</span></div><div className="studio-stat"><b>{statusCount('held')}</b><span>On hold</span></div></div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-bold">{controls.paused?'Studio is paused':'Daily publishing controls'}</h2><p className="mt-1 text-xs leading-6 text-slate-500">One question counts once. The daily limit covers all your plans.</p></div><button type="button" className={controls.paused?'studio-primary':'studio-secondary'} disabled={Boolean(busy)} onClick={()=>void saveControls(!controls.paused)}>{controls.paused?'Resume Studio':'Pause Studio'}</button></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label className="studio-field">Daily question limit<input aria-label="Daily question limit" className="studio-input" inputMode="numeric" value={limitText} onChange={(e)=>{setLimitText(e.target.value.replace(/\D/g,''));setControlsDirty(true);}} /></label>
        <div className="studio-field"><span>Daily limit timezone</span><StudioSelect ariaLabel="Daily limit timezone" value={controls.timezone} onChange={(val)=>{setControls({...controls,timezone:val});setControlsDirty(true);setStartAt(localStudioTime(new Date(Date.now()+10*60_000),val));}} options={[{value:'Asia/Seoul',label:'Korea · Seoul'},{value:'Asia/Yangon',label:'Myanmar · Yangon'},{value:'UTC',label:'UTC'}]} /></div>
        <button type="button" className="studio-secondary self-end" disabled={Boolean(busy)||!controlsDirty} onClick={()=>void saveControls()}>Save controls</button>
      </div>
    </details>
    <nav className="studio-tabs" aria-label="Telegram Studio sections">{(['plans','queue','preview','channel'] as const).map((id)=><button type="button" aria-current={tab===id?'page':undefined} className={tab===id?'is-active':''} key={id} onClick={()=>{setTab(id);void refresh();}}>{id==='channel'?'Connection':id[0].toUpperCase()+id.slice(1)}</button>)}</nav>
    <section hidden={tab!=='plans'} className="studio-panel"><TelegramAutomationPanel section="plan" onPreview={()=>{setTab('preview');void refresh();}} onAutoSend={()=>{setTab('queue');void refresh();}} /></section>
    <section hidden={tab!=='channel'} className="studio-panel"><TelegramAutomationPanel section="connection" /></section>
    {(tab==='queue'||tab==='preview') && <section className="space-y-4">
      <div className="studio-panel"><h2 className="text-base font-bold">{tab==='preview'?'Review before publishing':'Publication queue'}</h2><p className="mt-1 text-xs leading-6 text-slate-500">{tab==='preview'?'Generated previews stay here until you choose Publish. Edit any unsent card and recheck it.':'Late posts are held after 15 minutes. Resume by reviewing the run and choosing a new future time.'}</p>
        <div className="studio-field mt-4"><span>Run</span><StudioSelect ariaLabel="Studio run" value={runId} onChange={(val)=>setRunId(val)} options={[{value:'',label:'No pending runs',disabled:true},...eligibleRuns.map((run)=>({value:run.id,label:`${data?.schedules.find((s)=>s.id===run.scheduleId)?.name || 'Plan'} · ${run.trigger==='preview'?'Preview':'Scheduled'} · ${run.generatedCount}/${run.requestedCount} generated`}))]} /></div>
        {selectedRun && <p className="mt-2 text-xs text-slate-500">{selectedRun.status} · {selectedRun.publishedCount} sent · {selectedRun.duplicateCount} duplicates skipped{selectedRun.error?` · ${selectedRun.error}`:''}</p>}
      </div>
      {visible.length===0 && <div className="studio-empty">{selectedRun?.status==='running'?'Generating and checking questions. This view refreshes automatically.':'No posts here yet. Save a plan and choose Generate preview.'}</div>}
      <div className="grid gap-3 lg:grid-cols-2">{visible.map((post)=><article key={post.id} className="studio-panel">
        <div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-teal-800">Chapter {post.chapter} · {TYPE_NAMES[post.type]} · Q{post.sequence || 1}</span><span className={`studio-badge ${post.status==='held'||post.qaStatus==='rejected'?'warning':''}`}>{post.status}{post.qaStatus==='checking'?' · AI QA':post.qaStatus==='approved'?' · QA passed':''}</span></div>
        <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm font-semibold leading-7">{post.questionText}</p>
        <p className="mt-3 text-xs text-slate-500">{post.outputMode==='template'?`Built-in Image · ${post.imageCount || 1} image(s)`:post.outputMode==='text'?'Text':'Telegram Quiz'}{post.publishAt?` · ${localStudioTime(new Date(post.publishAt),controls.timezone).replace('T',' ')} (${controls.timezone})`:' · Unscheduled'}</p>
        {post.error && <p className="mt-2 text-xs leading-6 text-rose-700">{post.error}</p>}
        <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="studio-secondary" disabled={!post.content} onClick={()=>setPeek(post)}>Preview</button><button type="button" className="studio-secondary" disabled={!post.content||!['draft','held','queued'].includes(post.status)} onClick={()=>setEdit(post)}>Edit card</button>{post.status==='queued' && <button type="button" className="studio-secondary" disabled={Boolean(busy)} onClick={()=>void act(`hold:${post.id}`,()=>holdStudioPost(post.id),'Post held. Its later questions will wait.')}>Hold</button>}</div>
      </article>)}</div>
      {selectedRun && <div className="studio-panel"><h3 className="text-sm font-bold">{tab==='preview'?'Publish reviewed questions':'Reschedule unsent questions'}</h3><p className="mt-1 text-xs leading-6 text-slate-500">Draft and held questions are queued together in order. Already sent questions stay in history.</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="studio-field">Start time · {controls.timezone}<input aria-label="Publish start time" type="datetime-local" className="studio-input" value={startAt} onChange={(e)=>setStartAt(e.target.value)} /></label><label className="studio-field">Minutes between questions<input aria-label="Publication interval" inputMode="numeric" className="studio-input" value={interval} onChange={(e)=>setIntervalText(e.target.value.replace(/\D/g,''))} /></label></div><button type="button" className="studio-primary mt-4 w-full" disabled={!canPublish||Boolean(busy)} onClick={()=>void act('publish',async()=>{await publishStudioRun(runId,studioTimeToIso(startAt,controls.timezone),Number(interval));setTab('queue');},'Questions queued. Check the listed times before they are published.')}>{busy==='publish'?'Queuing…':tab==='preview'?'Publish to queue':'Reschedule to queue'}</button></div>}
    </section>}
    <details hidden={tab==='channel'} className="studio-panel">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-slate-900">
        <span>Saved plans ({data?.schedules.length || 0})</span>
        <span className="text-xs font-bold text-[#256b53]">Show / Hide ▾</span>
      </summary>
      <div className="mt-3 space-y-2">{data?.schedules.map((schedule)=><div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3" key={schedule.id}><div className="min-w-0"><p className="truncate text-sm font-semibold">{schedule.name}</p><p className="mt-1 text-xs text-slate-500">{schedule.paused?'Paused':schedule.enabled?'ON · Scheduled':'OFF · Manual'} · {schedule.postTimes.join(', ')} · {schedule.timezone}</p></div><div className="flex shrink-0 items-center gap-2"><button type="button" aria-pressed={schedule.enabled} className={`rounded-full px-3 py-1.5 text-xs font-black ${schedule.enabled ? 'bg-[#277b62] text-white' : 'bg-slate-200 text-slate-600'}`} disabled={Boolean(busy)} onClick={()=>void act(`toggle:${schedule.id}`,()=>saveTelegramSchedule({ ...schedule, cardStyle: 'library', enabled: !schedule.enabled }).then(()=>{}),schedule.enabled?'Schedule turned OFF.':'Schedule turned ON.')}>{schedule.enabled ? 'ON' : 'OFF'}</button><button type="button" className="studio-secondary shrink-0" disabled={Boolean(busy)} onClick={()=>void act(`pause:${schedule.id}`,()=>pauseStudioSchedule(schedule.id!,!schedule.paused),schedule.paused?'Plan resumed. Review held posts and choose new times.':'Plan paused, including generation and queue.')}>{schedule.paused?'Resume':'Pause'}</button></div></div>)}</div>
    </details>
    {message && <p role="status" className="studio-panel text-sm leading-7">{message}</p>}
    {edit?.content && <TelegramStudioCardEditor key={edit.id} post={edit} fallbackSettings={data?.schedules.find((s)=>s.id===edit.scheduleId)?.studioSettings} onClose={()=>setEdit(null)} onSave={async(content,settings,mode)=>{await editStudioPost(edit.id,edit.revision || 0,content,settings,mode);setEdit(null);setMessage('AI QA is running. This question is held while the text, image and audio are checked.');await refresh();}} />}
    {peek?.content && <div className="studio-modal-layer fixed inset-0 z-[100] overflow-y-auto bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-label="Post preview"><div className="studio-modal-panel mx-auto max-w-xl rounded-2xl bg-white p-4"><div className="mb-4 flex justify-between"><h2 className="text-base font-bold">Post preview</h2><button type="button" className="studio-secondary" onClick={()=>setPeek(null)}>Close</button></div><StudioCardPreview content={peek.content} chapter={peek.chapter} sequence={peek.sequence || 1} settings={normalizeStudioSettings(peek.studioSettings || data?.schedules.find((s)=>s.id===peek.scheduleId)?.studioSettings)} mode={peek.outputMode} /></div></div>}
  </div></div>;
};
