import React, { useMemo, useState } from 'react';
import { normalizeStudioSettings, renderStudioPages, TYPE_NAMES, type StudioQuestion, type StudioSettings } from '../supabase/functions/_shared/studio-layout';
import { StudioDesignEditor } from './StudioDesignEditor';
import { StudioSelect } from './StudioSelect';
import type { TelegramAutomationDashboard } from '../services/telegramAutomationService';

type Post = TelegramAutomationDashboard['queuedPosts'][number];
export const StudioCardPreview: React.FC<{ content: StudioQuestion; chapter: number; sequence: number; settings: StudioSettings; mode: string }> = ({ content, chapter, sequence, settings, mode }) => {
  const [page, setPage] = useState(0);
  const result = useMemo(() => {
    try { return { pages: renderStudioPages(chapter, content, sequence, settings), error: '' }; }
    catch (error: any) { return { pages: [], error: error.message }; }
  }, [content,chapter,sequence,settings]);
  const index = Math.min(page, Math.max(0,result.pages.length - 1));
  if (mode === 'text' || mode === 'quiz') return <div className="rounded-2xl border border-slate-200 bg-white p-5">
    <div className="mb-3 text-xs font-bold text-teal-800">{settings.branding.logoText} · Chapter {chapter} · {TYPE_NAMES[content.type]}</div>
    {content.type === 'listening' ? <p className="mb-4 text-sm text-slate-500">🎧 Attached Korean audio</p> : content.passage && <p className="mb-4 whitespace-pre-wrap text-sm leading-8">{content.passage}</p>}
    <p className="whitespace-pre-wrap text-base font-bold leading-8">{content.question_text}</p>
    <ol className="mt-4 space-y-2">{content.options.map((option,i) => <li key={i} className="rounded-lg bg-slate-50 p-3 text-sm">{i+1}. {option.text}</li>)}</ol>
    <p className="mt-4 rounded-lg bg-slate-200 p-2 text-xs text-slate-600">Answer and Myanmar explanation are hidden in a spoiler.</p>
  </div>;
  return <div className="space-y-3">
    {result.error ? <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{result.error}</p> : <>
      <div className="flex items-center justify-between gap-2 text-xs text-slate-500"><span>{result.pages.length} image{result.pages.length > 1 ? 's · one question' : ''}</span><span>1200 × {result.pages[index]?.height}</span></div>
      <div data-studio-preview className="studio-svg-preview overflow-hidden rounded-2xl" dangerouslySetInnerHTML={{ __html: result.pages[index]?.svg || '' }} />
      {result.pages.length > 1 && <div className="flex items-center justify-center gap-3"><button type="button" className="studio-secondary" disabled={index === 0} onClick={() => setPage(index-1)}>Previous image</button><span className="text-xs">{index+1}/{result.pages.length}</span><button type="button" className="studio-secondary" disabled={index === result.pages.length-1} onClick={() => setPage(index+1)}>Next image</button></div>}
      {content.type === 'listening' && <p className="text-xs text-slate-500">Korean audio is attached separately. The transcript stays in the editor.</p>}
    </>}
  </div>;
};

export const TelegramStudioCardEditor: React.FC<{ post: Post; fallbackSettings?: StudioSettings; onClose: () => void; onSave: (content: StudioQuestion, settings: StudioSettings, mode: 'text'|'template'|'quiz') => Promise<void> }> = ({ post, fallbackSettings, onClose, onSave }) => {
  const [content,setContent] = useState<StudioQuestion>(() => structuredClone(post.content!));
  const [settings,setSettings] = useState(() => normalizeStudioSettings(post.studioSettings || fallbackSettings));
  const [mode,setMode] = useState(post.outputMode);
  const [tab,setTab] = useState<'content'|'design'>('content');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const field = (key: 'title'|'passage'|'question_text'|'explanation_mm'|'transcript_kr',label: string,max: number,rows=3) => <label className="studio-field">{label}<textarea aria-label={label} className="studio-input" value={content[key] || ''} maxLength={max} rows={rows} onChange={(e) => setContent({...content,[key]:e.target.value})} /></label>;
  const submit = async () => {
    setError('');
    if (content.options.length !== 4 || content.options.some((o) => !o.text.trim()) || new Set(content.options.map((o) => o.text.trim())).size !== 4) { setError('Use four different answer choices.'); return; }
    if (!content.correct_option || !content.explanation_mm?.trim()) { setError('Select an answer and add its Myanmar explanation.'); return; }
    if (mode === 'template') { try { renderStudioPages(post.chapter,content,post.sequence || 1,settings); } catch(error:any) { setError(error.message); return; } }
    setBusy(true);
    try { await onSave({ ...content,correct_answer:content.options[content.correct_option-1].text },settings,mode); }
    catch(error:any) { setError(error.message); setBusy(false); }
  };
  return <div className="studio-modal-layer fixed inset-0 z-[100] overflow-y-auto bg-slate-950/50 p-2 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="studio-editor-title">
    <div className="studio-modal-panel mx-auto max-w-6xl rounded-2xl bg-white p-4 sm:p-6">
      <header className="mb-5 flex items-center justify-between gap-3"><div><h2 id="studio-editor-title" className="text-xl font-bold">Edit card</h2><p className="mt-1 text-xs text-slate-500">Chapter {post.chapter} · {TYPE_NAMES[content.type]} · Q{post.sequence || 1}</p></div><button className="studio-secondary" type="button" onClick={onClose} disabled={busy}>Close</button></header>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4">
          <div className="studio-tabs"><button type="button" className={tab==='content'?'is-active':''} onClick={()=>setTab('content')}>Text & answer</button><button type="button" className={tab==='design'?'is-active':''} onClick={()=>setTab('design')}>Theme & branding</button></div>
          <div className="studio-field">
            <span>Output</span>
            <StudioSelect
              ariaLabel="Card output"
              value={mode}
              onChange={(val) => setMode(val as typeof mode)}
              options={[
                { value: 'text', label: 'Text' },
                { value: 'template', label: 'Built-in Image' },
                { value: 'quiz', label: 'Telegram Quiz' },
              ]}
            />
          </div>
          {tab==='content' ? <>
            {field('title','Title',160,1)}
            {content.type !== 'listening' && field('passage','Reading passage',20000,6)}
            {field('question_text','Question',1500)}
            {content.options.map((option,index)=><label className="studio-field" key={index}>Choice {index+1}<textarea aria-label={`Choice ${index+1}`} className="studio-input" rows={2} value={option.text} maxLength={500} onChange={(e)=>setContent({...content,options:content.options.map((o,i)=>i===index?{...o,text:e.target.value}:o)})} /></label>)}
            <div className="studio-field">
              <span>Correct answer</span>
              <StudioSelect
                ariaLabel="Correct answer"
                value={String(content.correct_option || '')}
                onChange={(val) => setContent({ ...content, correct_option: Number(val) })}
                options={[
                  { value: '', label: 'Select answer', disabled: true },
                  ...content.options.map((o, i) => ({ value: String(i + 1), label: `${i + 1}. ${o.text}` })),
                ]}
              />
            </div>
            {field('explanation_mm','Myanmar explanation',2500,4)}
            {content.type==='listening' && <>{field('transcript_kr','Korean audio transcript — editor only',1000,5)}<p className="text-xs text-slate-500">Changing this text regenerates the audio during QA.</p></>}
          </> : <StudioDesignEditor value={settings} onChange={setSettings} />}
          <p className="rounded-xl bg-teal-50 p-3 text-xs leading-6 text-teal-900">Save holds this question and runs NVIDIA → Gemini QA. Review the result before choosing its new publication time.</p>
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          <button type="button" className="studio-primary w-full" disabled={busy} onClick={()=>void submit()}>{busy?'Starting review…':'Save & recheck with AI'}</button>
        </section>
        <section className="lg:sticky lg:top-4 lg:self-start"><h3 className="mb-3 text-sm font-bold">Post preview</h3><StudioCardPreview content={content} chapter={post.chapter} sequence={post.sequence || 1} settings={settings} mode={mode} /></section>
      </div>
    </div>
  </div>;
};
