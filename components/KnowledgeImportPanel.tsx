import React, { useState } from 'react';
import { BookOpenIcon, PaperClipIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { extractKnowledgeAtoms, saveKnowledgeAtoms } from '../services/knowledgeImportService';
import type { LogEntry } from '../services/geminiService';

const chapters = Array.from({ length: 60 }, (_, index) => index + 1);

export const KnowledgeImportPanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [chapter, setChapter] = useState(1);
  const [sourceText, setSourceText] = useState('');
  const [sourceLocation, setSourceLocation] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [previewCount, setPreviewCount] = useState<number | null>(null);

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
      const geminiKey = (localStorage.getItem('user_gemini_api_key') || '').trim();
      const glmKey = (localStorage.getItem('user_glm_api_key') || '').trim();
      if (!geminiKey) throw new Error('Save your Gemini API key in Settings first.');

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

      const atoms = await extractKnowledgeAtoms(chapter, sourceText, imageData, geminiKey, glmKey, addLog);
      setPreviewCount(atoms.length);
      const result = await saveKnowledgeAtoms(chapter, atoms, sourceLocation);
      setMessage(`Saved ${result.savedCount} verified knowledge atoms to Chapter ${chapter}${result.skippedCount ? ` • skipped ${result.skippedCount}` : ''}.`);
    } catch (error: any) {
      setMessage(error?.message || 'Knowledge import failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-4 top-36 z-40 flex items-center gap-2 rounded-full bg-amber-600 px-4 py-3 text-xs font-extrabold text-white shadow-xl active:scale-95"
      >
        <BookOpenIcon className="h-5 w-5" /> Import Knowledge
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="mx-auto my-6 max-w-2xl rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <div className="text-xl font-black text-slate-900">Chapter Knowledge Import</div>
            <div className="text-xs font-semibold text-slate-500">Text/photo → faithful extraction → GLM/Gemini → Gemini QA → Supabase Knowledge Bank</div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-600">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-extrabold text-slate-600">Chapter</label>
            <select value={chapter} onChange={(event) => setChapter(Number(event.target.value))} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold">
              {chapters.map((number) => <option key={number} value={number}>Chapter {number}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-extrabold text-slate-600">Source location / page (optional)</label>
            <input value={sourceLocation} onChange={(event) => setSourceLocation(event.target.value)} placeholder="e.g. Book 1 p.42 / Unit vocabulary" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold" />
          </div>
        </div>

        <textarea
          value={sourceText}
          onChange={(event) => setSourceText(event.target.value)}
          rows={8}
          placeholder="Paste official textbook section, vocabulary/grammar list, dialogue notes, or your source notes here. You can also attach a source image."
          className="mt-3 w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm font-semibold leading-relaxed text-slate-700 outline-none focus:border-amber-500"
        />

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700">
            <PaperClipIcon className="h-5 w-5" /> {file ? file.name : 'Attach source image'}
            <input type="file" accept="image/*" className="hidden" onChange={(event) => setFile(event.target.files?.[0] || null)} />
          </label>
          {file && <button type="button" onClick={() => setFile(null)} className="text-xs font-bold text-rose-600">Remove image</button>}
        </div>

        <div className="mt-4 rounded-xl bg-amber-50 p-3 text-xs font-semibold leading-relaxed text-amber-900">
          The importer stores compact knowledge atoms and provenance, not long textbook copies. Imported atoms are Gemini-verified and become available to <b>DB Source</b> generation immediately.
        </div>

        <button type="button" onClick={extractAndSave} disabled={busy || (!sourceText.trim() && !file)} className="mt-4 w-full rounded-xl bg-amber-600 px-5 py-4 text-sm font-extrabold text-white shadow disabled:bg-slate-300">
          {busy ? 'Extracting, checking & saving…' : 'Extract & Save Knowledge'}
        </button>

        {logs.length > 0 && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {logs.map((log) => (
              <div key={log.step} className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">
                {log.status === 'done' ? '✓' : log.status === 'error' ? '!' : '…'} {log.step} · {log.model}
              </div>
            ))}
          </div>
        )}

        {previewCount !== null && <div className="mt-3 text-xs font-bold text-slate-500">Verified extraction: {previewCount} atoms</div>}
        {message && <div className={`mt-3 rounded-xl p-3 text-sm font-bold ${message.startsWith('Saved') ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{message}</div>}
      </div>
    </div>
  );
};
