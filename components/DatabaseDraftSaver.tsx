import React, { useCallback, useEffect, useState } from 'react';
import { FlashcardContent } from '../types';
import { getContentBankStatus, saveGeneratedDraft, ContentBankStatus } from '../services/contentBankService';
import {
  getCachedAdminEmail,
  signInContentAdmin,
  signOutContentAdmin,
  signUpContentAdmin,
} from '../services/supabaseAdminAuthService';

const chapterNumbers = Array.from({ length: 60 }, (_, index) => index + 1);

export const DatabaseDraftSaver: React.FC = () => {
  const [content, setContent] = useState<FlashcardContent | null>(null);
  const [chapter, setChapter] = useState<string>('');
  const [status, setStatus] = useState<ContentBankStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState(getCachedAdminEmail() || '');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const refreshStatus = useCallback(async () => {
    try {
      const next = await getContentBankStatus();
      setStatus(next);
      if (next.email) setAuthEmail(next.email);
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

    window.addEventListener('topik:generated-content', handleGenerated as EventListener);
    window.addEventListener('topik:suggest-chapter', handleSuggestedChapter as EventListener);
    return () => {
      window.removeEventListener('topik:generated-content', handleGenerated as EventListener);
      window.removeEventListener('topik:suggest-chapter', handleSuggestedChapter as EventListener);
    };
  }, [refreshStatus]);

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

  const handleSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setMessage(null);
    try {
      await signInContentAdmin(authEmail, authPassword);
      setAuthPassword('');
      await refreshStatus();
      setMessage('Admin signed in.');
    } catch (error: any) {
      setMessage(error?.message || 'Admin sign in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignUp = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setMessage(null);
    try {
      const result = await signUpContentAdmin(authEmail, authPassword);
      setAuthPassword('');
      if (result.needsEmailConfirmation) {
        setMessage('Account created. Confirm the email, then Sign In.');
      } else {
        await refreshStatus();
        setMessage('Account created and signed in.');
      }
    } catch (error: any) {
      setMessage(error?.message || 'Admin account creation failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = () => {
    signOutContentAdmin();
    setStatus((current) => current ? { ...current, authenticated: false, authorized: false, email: undefined } : current);
    setMessage('Admin signed out.');
  };

  if (!isOpen) {
    return (
      <button onClick={() => setIsOpen(true)} className="fixed bottom-4 right-4 z-30 rounded-full bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-xl active:scale-95">
        {status?.authorized ? 'DB Draft' : 'DB Admin'}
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

      {!status?.authorized && (
        <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 text-xs font-extrabold text-slate-800">Admin Login</div>
          {!status?.authenticated ? (
            <>
              <input type="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="Admin email" autoComplete="username" className="mb-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-500" />
              <input type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') handleSignIn(); }} placeholder="Password" autoComplete="current-password" className="mb-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-500" />
              <div className="flex gap-2">
                <button onClick={handleSignIn} disabled={authBusy} className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50">{authBusy ? 'Please wait…' : 'Sign In'}</button>
                <button onClick={handleSignUp} disabled={authBusy} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold text-slate-700 disabled:opacity-50">First-time Sign Up</button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 text-[11px] font-semibold text-slate-600">Signed in as <span className="break-all font-extrabold text-slate-900">{status.email || authEmail}</span></div>
              <button onClick={handleSignOut} className="shrink-0 rounded-lg bg-slate-200 px-2 py-1 text-[10px] font-extrabold text-slate-700">Sign Out</button>
            </div>
          )}
          <div className="mt-2 rounded-lg bg-amber-50 px-2 py-2 text-[10px] font-semibold leading-relaxed text-amber-700">
            First setup only: the same lowercase email must exist in Supabase → Table Editor → content_admins.
          </div>
        </div>
      )}

      {status?.authorized && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2">
          <div className="min-w-0 text-[10px] font-bold text-emerald-700">Admin verified{status.email ? ` • ${status.email}` : ''}</div>
          <button onClick={handleSignOut} className="shrink-0 text-[10px] font-extrabold text-emerald-700 underline">Sign Out</button>
        </div>
      )}

      <div className="flex gap-2">
        <select value={chapter} onChange={(event) => setChapter(event.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-700 outline-none focus:border-emerald-500">
          <option value="">Chapter: Unassigned</option>
          {chapterNumbers.map((number) => <option key={number} value={number}>Chapter {number}</option>)}
        </select>
        <button onClick={handleSave} disabled={!content || !status?.authorized || saving} className={`rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-all active:scale-95 ${content && status?.authorized && !saving ? 'bg-emerald-600 hover:bg-emerald-700' : 'cursor-not-allowed bg-slate-300'}`}>
          {saving ? 'Saving…' : 'Save Draft'}
        </button>
      </div>

      {!content && status?.authorized && (
        <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[10px] font-semibold text-slate-600">
          Admin is ready. Generate manually, import knowledge, or use DB Source.
        </div>
      )}

      {content && (content as any).source_mode === 'database' && (
        <div className="mt-2 rounded-lg bg-cyan-50 px-3 py-2 text-[10px] font-bold text-cyan-800">
          Database Source • Chapter {(content as any).source_chapter} • {(content as any).source_knowledge_count || 0} knowledge atoms
        </div>
      )}

      {message && (
        <div className={`mt-2 break-words rounded-lg px-3 py-2 text-[11px] font-semibold ${message.startsWith('Saved:') || message.includes('signed in') || message.includes('created') ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
          {message}
        </div>
      )}
    </div>
  );
};
