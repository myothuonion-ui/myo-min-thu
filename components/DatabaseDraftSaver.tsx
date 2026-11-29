import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircleIcon, CircleStackIcon } from '@heroicons/react/24/solid';
import { StudioSelect } from './StudioSelect';
import type { FlashcardContent } from '../types';
import { getContentBankStatus, saveGeneratedDraft, type ContentBankStatus, type ReviewQuality } from '../services/contentBankService';

const chapterNumbers = Array.from({ length: 60 }, (_, index) => index + 1);
const qualityOptions: Array<{ id: ReviewQuality; label: string; detail: string }> = [
  { id: 'draft', label: 'Draft', detail: 'Needs more review' },
  { id: 'reviewed', label: 'Reviewed', detail: 'Text and answer checked' },
  { id: 'approved', label: 'Approved', detail: 'Final admin-approved content' },
];

export const DatabaseDraftSaver: React.FC<{ content: FlashcardContent }> = ({ content }) => {
  const suggestedChapter = Number((content as any).source_chapter || 0);
  const [chapter, setChapter] = useState(suggestedChapter >= 1 && suggestedChapter <= 60 ? String(suggestedChapter) : '');
  const [quality, setQuality] = useState<ReviewQuality>('draft');
  const [status, setStatus] = useState<ContentBankStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await getContentBankStatus());
    } catch (error: any) {
      setStatus({ configured: false, supabaseUrlConfigured: true, serviceRoleConfigured: false, mode: 'edge_function', authenticated: false, authorized: false });
      setMessage(error?.message || 'Database save is unavailable.');
    }
  }, []);

  useEffect(() => { refreshStatus(); }, [refreshStatus]);
  useEffect(() => {
    const next = Number((content as any).source_chapter || 0);
    if (next >= 1 && next <= 60) setChapter(String(next));
    setMessage(null);
  }, [content]);

  const openAccountSettings = () => window.dispatchEvent(new CustomEvent('topik:open-settings', { detail: 'account' }));
  const handleSave = async () => {
    if (!status?.authorized || saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const result = await saveGeneratedDraft(content, chapter ? Number(chapter) : null, undefined, quality);
      setMessage(`Saved ${result.contentId} as ${qualityOptions.find((item) => item.id === result.quality)?.label || result.quality}.`);
    } catch (error: any) {
      setMessage(error?.message || 'Database save failed.');
      await refreshStatus();
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mt-4 w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Save to database">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f8e5dc] text-[#9d4c39]"><CircleStackIcon className="h-5 w-5" /></span><span><span className="block text-sm font-black text-slate-950">Save to database</span><span className="block text-xs font-semibold text-slate-500">Nothing is saved until you press Save.</span></span></div>
        <button type="button" onClick={openAccountSettings} className={`rounded-xl border px-3 py-2 text-xs font-extrabold ${status?.authorized ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>{status?.authorized ? 'Admin connected' : 'Sign in'}</button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <span className="mb-1 block text-xs font-extrabold text-slate-600">Chapter</span>
          <StudioSelect
            ariaLabel="Chapter"
            value={chapter}
            onChange={(val) => { setChapter(val); setMessage(null); }}
            options={[
              { value: '', label: 'Unassigned' },
              ...chapterNumbers.map((number) => ({ value: String(number), label: `Chapter ${number}` })),
            ]}
          />
        </div>
        <div>
          <span className="mb-1 block text-xs font-extrabold text-slate-600">Content quality</span>
          <StudioSelect
            ariaLabel="Content quality"
            value={quality}
            onChange={(val) => { setQuality(val as ReviewQuality); setMessage(null); }}
            options={qualityOptions.map((option) => ({ value: option.id, label: `${option.label} · ${option.detail}` }))}
          />
        </div>
      </div>

      <button type="button" onClick={handleSave} disabled={!status?.authorized || saving} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#c8664a] px-4 py-3 text-sm font-extrabold text-white disabled:bg-slate-300"><CheckCircleIcon className="h-5 w-5" /> {saving ? 'Saving…' : `Save as ${qualityOptions.find((item) => item.id === quality)?.label}`}</button>
      {message && <div role="status" className={`mt-3 rounded-xl px-3 py-2 text-xs font-bold ${message.startsWith('Saved') ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{message}</div>}
    </section>
  );
};
