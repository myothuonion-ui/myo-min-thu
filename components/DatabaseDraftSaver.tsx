import React, { useCallback, useEffect, useState } from 'react';
import { FlashcardContent } from '../types';
import { getContentBankStatus, saveGeneratedDraft, ContentBankStatus } from '../services/contentBankService';

const chapterNumbers = Array.from({ length: 60 }, (_, index) => index + 1);

export const DatabaseDraftSaver: React.FC = () => {
  const [content, setContent] = useState<FlashcardContent | null>(null);
  const [chapter, setChapter] = useState<string>('');
  const [status, setStatus] = useState<ContentBankStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await getContentBankStatus());
    } catch (error: any) {
      setStatus({ configured: false, supabaseUrlConfigured: true, serviceRoleConfigured: false, mode: 'edge_function', authenticated: false, authorized: false });
      setMessage(error?.message || 'Content Bank is unavailable.');
    }
  }, []);

  useEffect(() => {
    refreshStatus();

    const handleGenerated = (event: Event) => {
      const customEvent = event as CustomEvent<FlashcardContent>;
      if (!customEvent.detail) return;
      setContent(customEvent.detail);
      const suggested = Number((customEvent.detail as any).source_chapter || 0);
      if (suggested >= 1 && suggested <= 60) setChapter(String(suggested));
      setMessage(null);
      setIsOpen(true);
    };

    const handleSuggestedChapter = (event: Event) => {
      const suggested = Number((event as CustomEvent<number>).detail);
      if (suggested >= 1 && suggested <= 60) setChapter(String(suggested));
    };

    const handleAuthChanged = () => {
      refreshStatus();
    };

    window.addEventListener('topik:generated-content', handleGenerated as EventListener);
    window.addEventListener('topik:suggest-chapter', handleSuggestedChapter as EventListener);
    window.addEventListener('topik:admin-auth-changed', handleAuthChanged);
    return () => {
      window.removeEventListener('topik:generated-content', handleGenerated as EventListener);
      window.removeEventListener('topik:suggest-chapter', handleSuggestedChapter as EventListener);
      window.removeEventListener('topik:admin-auth-changed', handleAuthChanged);
    };
  }, [refreshStatus]);

  const openAccountSettings = () => {
    window.dispatchEvent(new CustomEvent('topik:open-settings', { detail: 'account' }));
  };

  const handleSave = async () => {
    if (!content || !status?.authorized || saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const result = await saveGeneratedDraft(content, chapter ? Number(chapter) : null);
      setMessage(`Saved: ${result.contentId}${result.audioStored ? ' • audio stored' : ''}`);
    } catch (error: any) {
      setMessage(error?.message || 'Save failed');
      await refreshStatus();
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
          <div className="text-xs text-slate-500">Latest: <span className="font-bold text-indigo-600">{content?.type || 'No draft yet'}</span></div>
          <div className="mt-1 text-[10px] font-bold uppercase tracking-wide text-emerald-600">Supabase Edge • Online</div>
        </div>
        <button onClick={() => setIsOpen(false)} className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-500">Hide</button>
      </div>

      {status?.authorized ? (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2">
          <div className="min-w-0 text-[11px] font-extrabold text-emerald-700">
            Admin connected{status.email ? ` • ${status.email}` : ''}
          </div>
          <button onClick={openAccountSettings} className="shrink-0 text-[10px] font-extrabold text-emerald-700 underline">Account</button>
        </div>
      ) : (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <div className="text-xs font-extrabold text-amber-800">Admin sign-in required to save drafts.</div>
          <button onClick={openAccountSettings} className="mt-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-extrabold text-white">Open ⚙ Settings</button>
        </div>
      )}

      <div className="flex gap-2">
        <select
          value={chapter}
          onChange={(event) => setChapter(event.target.value)}
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-700 outline-none focus:border-emerald-500"
        >
          <option value="">Chapter: Unassigned</option>
          {chapterNumbers.map((number) => <option key={number} value={number}>Chapter {number}</option>)}
        </select>
        <button
          onClick={handleSave}
          disabled={!content || !status?.authorized || saving}
          className={`rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-all active:scale-95 ${content && status?.authorized && !saving ? 'bg-emerald-600 hover:bg-emerald-700' : 'cursor-not-allowed bg-slate-300'}`}
        >
          {saving ? 'Saving…' : 'Save Draft'}
        </button>
      </div>

      {!content && status?.authorized && (
        <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[10px] font-semibold text-slate-600">
          Ready. Generate manually, import knowledge, or use DB Source.
        </div>
      )}

      {content && (content as any).source_mode === 'database' && (
        <div className="mt-2 rounded-lg bg-cyan-50 px-3 py-2 text-[10px] font-bold text-cyan-800">
          Database Source • Chapter {(content as any).source_chapter} • {(content as any).source_knowledge_count || 0} knowledge atoms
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
