import React, { useEffect, useState } from 'react';
import { FlashcardContent } from '../types';
import { getContentBankStatus, saveGeneratedDraft, ContentBankStatus } from '../services/contentBankService';

const chapterNumbers = Array.from({ length: 60 }, (_, index) => index + 1);

export const DatabaseDraftSaver: React.FC = () => {
  const [content, setContent] = useState<FlashcardContent | null>(null);
  const [chapter, setChapter] = useState<string>('');
  const [status, setStatus] = useState<ContentBankStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(true);

  useEffect(() => {
    getContentBankStatus()
      .then(setStatus)
      .catch(() => setStatus({ configured: false, supabaseUrlConfigured: false, serviceRoleConfigured: false }));

    const handleGenerated = (event: Event) => {
      const customEvent = event as CustomEvent<FlashcardContent>;
      if (!customEvent.detail) return;
      setContent(customEvent.detail);
      setMessage(null);
      setIsOpen(true);
    };

    window.addEventListener('topik:generated-content', handleGenerated as EventListener);
    return () => window.removeEventListener('topik:generated-content', handleGenerated as EventListener);
  }, []);

  if (!content) return null;

  const handleSave = async () => {
    if (!status?.configured || saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const result = await saveGeneratedDraft(content, chapter ? Number(chapter) : null);
      setMessage(`Saved: ${result.contentId}`);
    } catch (error: any) {
      setMessage(error?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-4 right-4 z-30 rounded-full bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-xl active:scale-95"
      >
        DB Draft
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 z-30 mx-auto max-w-sm rounded-2xl border border-emerald-200 bg-white/95 p-4 shadow-2xl backdrop-blur-md">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-extrabold text-slate-900">EPS Content Bank</div>
          <div className="text-xs text-slate-500">
            Latest: <span className="font-bold text-indigo-600">{content.type}</span>
          </div>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-500"
        >
          Hide
        </button>
      </div>

      <div className="flex gap-2">
        <select
          value={chapter}
          onChange={(event) => setChapter(event.target.value)}
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-700 outline-none focus:border-emerald-500"
        >
          <option value="">Chapter: Unassigned</option>
          {chapterNumbers.map((number) => (
            <option key={number} value={number}>Chapter {number}</option>
          ))}
        </select>

        <button
          onClick={handleSave}
          disabled={!status?.configured || saving}
          className={`rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-all active:scale-95 ${
            status?.configured && !saving
              ? 'bg-emerald-600 hover:bg-emerald-700'
              : 'cursor-not-allowed bg-slate-300'
          }`}
        >
          {saving ? 'Saving…' : 'Save Draft'}
        </button>
      </div>

      {!status?.configured && (
        <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-700">
          Server DB secret is not configured yet.
        </div>
      )}

      {message && (
        <div className={`mt-2 break-words rounded-lg px-3 py-2 text-[11px] font-semibold ${message.startsWith('Saved:') ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
          {message}
        </div>
      )}
    </div>
  );
};
