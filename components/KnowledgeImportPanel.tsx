import React, { useEffect, useState } from 'react';
import { BookOpenIcon, PaperClipIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { extractKnowledgeAtoms, saveKnowledgeAtoms } from '../services/knowledgeImportService';
import type { LogEntry } from '../services/geminiService';
import { getProviderSettings } from '../services/appSettingsService';

const chapters = Array.from({ length: 60 }, (_, index) => index + 1);

export const KnowledgeImportPanel: React.FC<{ embedded?: boolean; hideHeader?: boolean }> = ({ embedded = false, hideHeader = false }) => {
  const [open, setOpen] = useState(false);
  const [chapter, setChapter] = useState(1);
  const [sourceText, setSourceText] = useState('');
  const [sourceLocation, setSourceLocation] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [previewCount, setPreviewCount] = useState<number | null>(null);

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    window.addEventListener('topik:open-knowledge', handleOpen);
    return () => window.removeEventListener('topik:open-knowledge', handleOpen);
  }, []);

  const addLog = (entry: LogEntry) => {
    setLogs((previous) => {
      const index = previous.findIndex((item) => item.step === entry.step);
      if (index < 0) return [...previous, entry];
      const next = [...previous];
      next[index] = entry;
      return next;
    });
  };

  const extractAndSave = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    setPreviewCount(null);
    setLogs([]);
    try {
      const settings = getProviderSettings();
      if (!settings.geminiApiKey) throw new Error('Save your Gemini API key in Settings first.');

      let imageData: { mimeType: string; base64: string } | null = null;
      if (file) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        imageData = { mimeType: file.type || 'image/png', base64: dataUrl.split(',')[1] || '' };
      }

      const atoms = await extractKnowledgeAtoms(chapter, sourceText, imageData, settings.geminiApiKey, settings.glmApiKey, settings.nvidiaModel, addLog);
      setPreviewCount(atoms.length);
      const result = await saveKnowledgeAtoms(chapter, atoms, sourceLocation);
      setMessage(`Saved ${result.savedCount} verified knowledge atoms to Chapter ${chapter}${result.skippedCount ? ` • skipped ${result.skippedCount}` : ''}.`);
    } catch (error: any) {
      setMessage(error?.message || 'Knowledge import failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!open && !embedded) return null;

  return (
    <div className={embedded ? 'studio-workspace-page' : 'studio-modal-layer fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-slate-950/45 p-2 backdrop-blur-md sm:p-5'} role={embedded ? 'region' : 'dialog'} aria-modal={embedded ? undefined : true} aria-label="Knowledge Import" onMouseDown={(event) => { if (!embedded && event.target === event.currentTarget && !busy) setOpen(false); }}>
      <div className={embedded ? 'studio-workspace-panel w-full max-w-4xl overflow-hidden rounded-[28px] border border-white/80 bg-white/95 p-4 sm:p-6' : 'studio-modal-panel max-h-[calc(100dvh-1rem)] w-full max-w-2xl overflow-y-auto rounded-[28px] border border-white/80 bg-white/95 p-4 shadow-[0_30px_100px_rgba(15,23,42,0.22)] backdrop-blur-2xl sm:max-h-[calc(100dvh-2.5rem)] sm:p-5'}>
        {!hideHeader && <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xl font-black text-slate-950"><BookOpenIcon className="h-6 w-6 text-amber-600" /> Knowledge Bank Import</div>
            <div className="mt-1 text-xs font-semibold text-slate-500">Text/photo → faithful extraction → GLM/Gemini → QA → Supabase</div>
          </div>
          {!embedded && <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-600 transition hover:bg-slate-200">
            <XMarkIcon className="h-5 w-5" />
          </button>}
        </div>}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-extrabold text-slate-600">Chapter</label>
            <select value={chapter} onChange={(event) => setChapter(Number(event.target.value))} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold outline-none focus:border-amber-500">
              {chapters.map((number) => <option key={number} value={number}>Chapter {number}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-extrabold text-slate-600">Source location / page</label>
            <input value={sourceLocation} onChange={(event) => setSourceLocation(event.target.value)} placeholder="e.g. Book 1 p.42 / Unit vocabulary" className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold outline-none focus:border-amber-500" />
          </div>
        </div>

        <textarea
          value={sourceText}
          onChange={(event) => setSourceText(event.target.value)}
          rows={8}
          placeholder="Paste official textbook section, vocabulary/grammar list, dialogue notes, or source notes here. You can also attach a source image."
          className="mt-3 w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm font-semibold leading-relaxed text-slate-700 outline-none focus:border-amber-500"
        />

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 shadow-sm transition hover:-translate-y-0.5">
            <PaperClipIcon className="h-5 w-5" /> {file ? file.name : 'Attach source image'}
            <input type="file" accept="image/*" className="hidden" onChange={(event) => setFile(event.target.files?.[0] || null)} />
          </label>
          {file && <button type="button" onClick={() => setFile(null)} className="text-xs font-bold text-rose-600">Remove image</button>}
        </div>

        <div className="mt-4 rounded-2xl border border-amber-100 bg-gradient-to-r from-amber-50 to-orange-50 p-3 text-xs font-semibold leading-relaxed text-amber-950">
          The complete official Part 1/2 textbook is already stored separately. Use this page only for extra notes or corrected supplemental knowledge; provenance is retained.
        </div>

        <button type="button" onClick={extractAndSave} disabled={busy || (!sourceText.trim() && !file)} className="mt-4 w-full rounded-2xl bg-gradient-to-r from-amber-600 to-orange-600 px-5 py-4 text-sm font-extrabold text-white shadow-lg shadow-amber-600/10 transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:bg-slate-300">
          {busy ? 'Extracting, checking & saving…' : 'Extract & Save Knowledge'}
        </button>

        {logs.length > 0 && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {logs.map((log, index) => (
              <div key={log.step} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs font-bold text-slate-600">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[10px] font-black text-amber-600 shadow-sm">{log.status === 'done' ? '✓' : index + 1}</span>
                <span className="truncate">{log.step}</span>
                <span className="ml-auto rounded-full bg-white px-2 py-1 text-[9px] font-black text-slate-400">{log.model}</span>
              </div>
            ))}
          </div>
        )}

        {previewCount !== null && <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-500">Verified extraction: {previewCount} atoms</div>}
        {message && <div className={`mt-3 rounded-2xl p-3 text-sm font-bold ${message.startsWith('Saved') ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{message}</div>}
      </div>
    </div>
  );
};
