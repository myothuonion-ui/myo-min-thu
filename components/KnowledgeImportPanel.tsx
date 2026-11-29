import React, { useEffect, useState } from 'react';
import { AcademicCapIcon, CheckCircleIcon, DocumentTextIcon, PaperClipIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { StudioSelect } from './StudioSelect';
import { extractKnowledgeAtoms, saveKnowledgeAtoms, type KnowledgeAtom } from '../services/knowledgeImportService';
import type { LogEntry } from '../services/geminiService';
import { getProviderSettings } from '../services/appSettingsService';

const chapters = Array.from({ length: 60 }, (_, index) => index + 1);
const knowledgeTypes: KnowledgeAtom['knowledge_type'][] = ['vocabulary', 'grammar', 'expression', 'collocation', 'concept', 'dialogue_pattern', 'reading_pattern', 'listening_pattern', 'workplace', 'culture', 'safety', 'law', 'sign', 'form', 'other'];

export const KnowledgeImportPanel: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const [open, setOpen] = useState(false);
  const [chapter, setChapter] = useState(1);
  const [defaultType, setDefaultType] = useState<KnowledgeAtom['knowledge_type']>('vocabulary');
  const [sourceText, setSourceText] = useState('');
  const [sourceLocation, setSourceLocation] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<'extract' | 'save' | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [atoms, setAtoms] = useState<KnowledgeAtom[]>([]);
  const [reviewed, setReviewed] = useState(false);

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    window.addEventListener('topik:open-knowledge', handleOpen);
    return () => window.removeEventListener('topik:open-knowledge', handleOpen);
  }, []);

  const addLog = (entry: LogEntry) => setLogs((previous) => {
    const index = previous.findIndex((item) => item.step === entry.step);
    if (index < 0) return [...previous, entry];
    const next = [...previous];
    next[index] = entry;
    return next;
  });

  const readSource = async () => {
    let text = sourceText.trim();
    let attachment: { mimeType: string; base64: string } | null = null;
    if (!file) return { text, attachment };
    const lowerName = file.name.toLowerCase();
    const isPlainText = file.type.startsWith('text/') || ['.txt', '.md', '.csv', '.json'].some((extension) => lowerName.endsWith(extension));
    if (isPlainText) {
      text = `${text}\n\n--- ${file.name} ---\n${await file.text()}`.trim();
      return { text, attachment };
    }
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      throw new Error('Use an image, PDF, TXT, Markdown, CSV, or JSON document.');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    attachment = { mimeType: file.type || 'application/pdf', base64: dataUrl.split(',')[1] || '' };
    return { text, attachment };
  };

  const extract = async () => {
    if (busy) return;
    setBusy('extract');
    setMessage(null);
    setAtoms([]);
    setReviewed(false);
    setLogs([]);
    try {
      const settings = getProviderSettings();
      if (!settings.geminiApiKey) throw new Error('Save your Gemini API key in Settings first.');
      const source = await readSource();
      const extracted = await extractKnowledgeAtoms(chapter, source.text, source.attachment, settings.geminiApiKey, settings.glmApiKey, settings.nvidiaModel, addLog);
      setAtoms(extracted.map((atom) => ({ ...atom, knowledge_type: atom.knowledge_type || defaultType })));
      setMessage(`Extraction preview ready: ${extracted.length} items. Review and edit before saving.`);
    } catch (error: any) {
      setMessage(error?.message || 'Knowledge extraction failed.');
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (busy || !reviewed || atoms.length === 0) return;
    setBusy('save');
    setMessage(null);
    try {
      const result = await saveKnowledgeAtoms(chapter, atoms, sourceLocation);
      setMessage(`Saved ${result.savedCount} verified knowledge items to Chapter ${chapter}${result.skippedCount ? ` · skipped ${result.skippedCount}` : ''}.`);
      setReviewed(false);
    } catch (error: any) {
      setMessage(error?.message || 'Knowledge save failed.');
    } finally {
      setBusy(null);
    }
  };

  const updateAtom = (index: number, patch: Partial<KnowledgeAtom>) => {
    setAtoms((current) => current.map((atom, atomIndex) => atomIndex === index ? { ...atom, ...patch } : atom));
    setReviewed(false);
  };

  if (!open && !embedded) return null;

  return (
    <div className={embedded ? 'studio-workspace-page' : 'studio-modal-layer fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-slate-950/45 p-2 backdrop-blur-md sm:p-5'} role={embedded ? 'region' : 'dialog'} aria-modal={embedded ? undefined : true} aria-label="Knowledge" onMouseDown={(event) => { if (!embedded && event.target === event.currentTarget && !busy) setOpen(false); }}>
      <section className={embedded ? 'studio-workspace-panel w-full max-w-5xl rounded-[28px] border bg-white/95 p-4 sm:p-6' : 'studio-modal-panel max-h-[calc(100dvh-1rem)] w-full max-w-3xl overflow-y-auto rounded-[28px] border bg-white/95 p-4 shadow-2xl sm:max-h-[calc(100dvh-2.5rem)] sm:p-6'}>
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xl font-black text-slate-950"><AcademicCapIcon className="h-6 w-6 text-[#c8664a]" /> Knowledge</div>
            <div className="mt-1 text-xs font-semibold text-slate-500">Import → AI extraction preview → your review → verified database save</div>
          </div>
          {!embedded && <button type="button" onClick={() => setOpen(false)} disabled={Boolean(busy)} className="rounded-full bg-slate-100 p-2 text-slate-600"><XMarkIcon className="h-5 w-5" /></button>}
        </header>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <span className="mb-1 block text-xs font-extrabold text-slate-600">Chapter</span>
            <StudioSelect
              ariaLabel="Knowledge chapter"
              value={String(chapter)}
              onChange={(val) => { setChapter(Number(val)); setReviewed(false); }}
              options={chapters.map((number) => ({ value: String(number), label: `Chapter ${number}` }))}
            />
          </div>
          <div>
            <span className="mb-1 block text-xs font-extrabold text-slate-600">Default knowledge type</span>
            <StudioSelect
              ariaLabel="Default knowledge type"
              value={defaultType}
              onChange={(val) => setDefaultType(val as KnowledgeAtom['knowledge_type'])}
              options={knowledgeTypes.map((type) => ({ value: type, label: type.replace(/_/g, ' ') }))}
            />
          </div>
          <label className="block"><span className="mb-1 block text-xs font-extrabold text-slate-600">Source / page</span><input value={sourceLocation} onChange={(event) => setSourceLocation(event.target.value)} placeholder="Book 1 p.42" className="w-full rounded-xl border px-3 py-3 text-sm font-semibold" /></label>
        </div>

        <textarea value={sourceText} onChange={(event) => { setSourceText(event.target.value); setReviewed(false); }} rows={7} placeholder="Paste textbook notes or verified source text here…" className="mt-3 w-full rounded-2xl border p-4 text-sm font-semibold leading-relaxed" />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border bg-white px-4 py-3 text-sm font-bold text-slate-700"><PaperClipIcon className="h-5 w-5" /> {file ? file.name : 'Attach image or document'}<input type="file" accept="image/*,application/pdf,text/plain,text/markdown,text/csv,application/json,.txt,.md,.csv,.json,.pdf" className="hidden" onChange={(event) => { setFile(event.target.files?.[0] || null); setReviewed(false); }} /></label>
          {file && <button type="button" onClick={() => { setFile(null); setReviewed(false); }} className="text-xs font-bold text-rose-600">Remove file</button>}
          <span className="text-[11px] font-semibold text-slate-500">Image, PDF, TXT, Markdown, CSV or JSON</span>
        </div>

        <button type="button" onClick={extract} disabled={Boolean(busy) || (!sourceText.trim() && !file)} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-4 text-sm font-extrabold text-white disabled:bg-slate-300"><DocumentTextIcon className="h-5 w-5" /> {busy === 'extract' ? 'Extracting & checking…' : 'Extract Knowledge Preview'}</button>

        {logs.length > 0 && <div className="mt-4 grid gap-2 sm:grid-cols-2">{logs.map((log) => <div key={log.step} className="rounded-xl border bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">{log.status === 'done' ? '✓' : '•'} {log.step}<span className="ml-2 text-[10px] text-slate-400">{log.model}</span></div>)}</div>}

        {atoms.length > 0 && <section className="mt-5 border-t border-slate-200 pt-5">
          <div className="flex items-end justify-between gap-3"><div><div className="text-base font-black text-slate-950">AI extraction preview</div><div className="text-xs font-semibold text-slate-500">Edit or remove every item before approval.</div></div><span className="rounded-full bg-[#f8e5dc] px-3 py-1 text-xs font-black text-[#8f4434]">{atoms.length} items</span></div>
          <div className="mt-3 space-y-3">{atoms.map((atom, index) => <article key={`${atom.canonical_key}-${index}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto]">
              <StudioSelect
                ariaLabel={`Knowledge ${index + 1} type`}
                value={atom.knowledge_type}
                onChange={(val) => updateAtom(index, { knowledge_type: val as KnowledgeAtom['knowledge_type'] })}
                options={knowledgeTypes.map((type) => ({ value: type, label: type.replace(/_/g, ' ') }))}
              />
              <input value={atom.label_ko || atom.canonical_key} onChange={(event) => updateAtom(index, { label_ko: event.target.value, canonical_key: atom.canonical_key || event.target.value })} className="rounded-xl border px-3 py-2 text-sm font-bold" aria-label={`Knowledge ${index + 1} Korean label`} />
              <button type="button" onClick={() => { setAtoms((current) => current.filter((_, itemIndex) => itemIndex !== index)); setReviewed(false); }} className="rounded-xl border border-rose-200 p-2 text-rose-600" aria-label={`Remove knowledge item ${index + 1}`}><TrashIcon className="h-5 w-5" /></button>
            </div>
            <textarea value={atom.content_ko || ''} onChange={(event) => updateAtom(index, { content_ko: event.target.value })} rows={2} placeholder="Korean knowledge" className="mt-3 w-full rounded-xl border px-3 py-2 text-sm font-semibold" />
            <textarea value={atom.content_mm || ''} onChange={(event) => updateAtom(index, { content_mm: event.target.value })} rows={2} placeholder="Myanmar explanation" className="mt-2 w-full rounded-xl border px-3 py-2 text-sm font-semibold" />
          </article>)}</div>
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"><input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} className="mt-0.5 h-5 w-5" /><span><span className="block text-sm font-black text-slate-900">I reviewed these items</span><span className="mt-1 block text-xs font-semibold text-slate-500">Only checked, user-approved items will be saved as verified knowledge.</span></span></label>
          <button type="button" onClick={save} disabled={Boolean(busy) || !reviewed || atoms.length === 0} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#c8664a] px-5 py-4 text-sm font-extrabold text-white disabled:bg-slate-300"><CheckCircleIcon className="h-5 w-5" /> {busy === 'save' ? 'Saving…' : 'Save Verified Knowledge'}</button>
        </section>}

        {message && <div role="status" className={`mt-4 rounded-xl px-4 py-3 text-sm font-bold ${message.startsWith('Saved') || message.includes('preview ready') ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{message}</div>}
      </section>
    </div>
  );
};
