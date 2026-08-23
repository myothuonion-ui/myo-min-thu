import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircleIcon, CircleStackIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { FlashcardContent } from '../types';
import { getContentBankStatus, saveGeneratedDraft, ContentBankStatus } from '../services/contentBankService';

const chapterNumbers = Array.from({ length: 60 }, (_, index) => index + 1);

export const DatabaseDraftSaver: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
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
    };

    const handleSuggestedChapter = (event: Event) => {
      const suggested = Number((event as CustomEvent<number>).detail);
      if (suggested >= 1 && suggested <= 60) setChapter(String(suggested));
    };

    const handleAuthChanged = () => refreshStatus();
    const handleOpen = () => setIsOpen(true);

    window.addEventListener('topik:generated-content', handleGenerated as EventListener);
    window.addEventListener('topik:suggest-chapter', handleSuggestedChapter as EventListener);
    window.addEventListener('topik:admin-auth-changed', handleAuthChanged);
    window.addEventListener('topik:open-content-bank', handleOpen);
    return () => {
      window.removeEventListener('topik:generated-content', handleGenerated as EventListener);
      window.removeEventListener('topik:suggest-chapter', handleSuggestedChapter as EventListener);
      window.removeEventListener('topik:admin-auth-changed', handleAuthChanged);
      window.removeEventListener('topik:open-content-bank', handleOpen);
    };
  }, [refreshStatus]);

  const openAccountSettings = () => {
    setIsOpen(false);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent('topik:open-settings', { detail: 'account' })), 0);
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

  if (!isOpen && !embedded) return null;

  const isDatabaseSource = Boolean(content && (content as any).source_mode === 'database');

  return (
    <div className={embedded ? 'studio-workspace-page' : 'studio-modal-layer fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-2 backdrop-blur-sm sm:p-5'} role={embedded ? 'region' : 'dialog'} aria-modal={embedded ? undefined : true} aria-label="Content Bank" onMouseDown={(event) => { if (!embedded && event.target === event.currentTarget) setIsOpen(false); }}>
      <section className={embedded ? 'studio-workspace-panel w-full max-w-4xl overflow-hidden rounded-[26px] border border-white/80 bg-white/95' : 'studio-modal-panel max-h-[calc(100dvh-1rem)] w-full max-w-2xl overflow-y-auto rounded-[26px] border border-white/80 bg-white/95 shadow-[0_30px_100px_rgba(15,23,42,0.24)] backdrop-blur-2xl sm:max-h-[calc(100dvh-2.5rem)]'}>
        <div className="sticky top-0 z-10 border-b border-slate-200/80 bg-white/85 px-5 py-4 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-cyan-600 text-white shadow-lg shadow-emerald-500/15">
                <CircleStackIcon className="h-6 w-6" />
              </div>
              <div>
                <div className="text-lg font-black text-slate-950">Content Bank</div>
                <div className="text-xs font-semibold text-slate-500">Review metadata and save generated drafts</div>
              </div>
            </div>
            {!embedded && <button onClick={() => setIsOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-600 transition hover:bg-slate-200"><XMarkIcon className="h-5 w-5" /></button>}
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div className={`rounded-2xl border p-4 ${status?.authorized ? 'border-emerald-100 bg-emerald-50/80' : 'border-amber-100 bg-amber-50/80'}`}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className={`flex items-center gap-2 text-sm font-black ${status?.authorized ? 'text-emerald-800' : 'text-amber-800'}`}>
                  {status?.authorized && <CheckCircleIcon className="h-5 w-5" />}
                  {status?.authorized ? 'Admin connected' : 'Admin sign-in required'}
                </div>
                <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Supabase Edge • {status?.configured ? 'Online' : 'Unavailable'}</div>
                {status?.email && <div className="mt-1 break-all text-[11px] font-semibold text-slate-500">{status.email}</div>}
              </div>
              <button onClick={openAccountSettings} className="rounded-xl bg-white px-3 py-2 text-[10px] font-extrabold text-slate-700 shadow-sm">Account</button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">Latest generated content</div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <div className="text-base font-black capitalize text-slate-950">{content?.type || 'No draft yet'}</div>
              {content && <span className="rounded-full bg-indigo-50 px-3 py-1 text-[10px] font-black text-indigo-600">Ready to review</span>}
            </div>
            {!content && <div className="mt-2 text-xs font-semibold leading-relaxed text-slate-500">Generate manually, use DB Source, or create a Listening item. The latest result will appear here.</div>}
          </div>

          {isDatabaseSource && (
            <div className="rounded-2xl border border-cyan-100 bg-cyan-50/80 p-4">
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-600">Database Source</div>
              <div className="mt-1 text-sm font-extrabold text-cyan-950">Chapter {(content as any).source_chapter}</div>
              <div className="mt-1 text-xs font-semibold text-cyan-800">{(content as any).source_textbook_page_count || 0} official pages · {(content as any).source_knowledge_count || 0} supplementary atoms used</div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <label className="mb-2 block text-xs font-extrabold text-slate-600">Assign chapter</label>
            <select
              value={chapter}
              onChange={(event) => setChapter(event.target.value)}
              className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm font-bold text-slate-700 outline-none focus:border-emerald-500"
            >
              <option value="">Unassigned</option>
              {chapterNumbers.map((number) => <option key={number} value={number}>Chapter {number}</option>)}
            </select>
          </div>

          {!status?.authorized && (
            <button onClick={openAccountSettings} className="w-full rounded-2xl bg-slate-950 px-4 py-3 text-sm font-extrabold text-white shadow-lg">Open Settings & Sign In</button>
          )}

          <button
            onClick={handleSave}
            disabled={!content || !status?.authorized || saving}
            className={`w-full rounded-2xl px-4 py-4 text-sm font-extrabold text-white shadow-lg transition active:scale-[0.99] ${content && status?.authorized && !saving ? 'bg-gradient-to-r from-emerald-600 to-cyan-600 shadow-emerald-600/10 hover:-translate-y-0.5' : 'cursor-not-allowed bg-slate-300 shadow-none'}`}
          >
            {saving ? 'Saving…' : 'Save Draft'}
          </button>

          {message && (
            <div className={`break-words rounded-2xl px-4 py-3 text-sm font-bold ${message.startsWith('Saved:') ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
              {message}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
