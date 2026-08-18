import React, { useEffect, useMemo, useState } from 'react';
import { ArrowPathIcon, CheckCircleIcon, XMarkIcon } from '@heroicons/react/24/solid';

export type UpdateProgress = {
  stage: 'downloading' | 'verifying' | 'installing' | 'error' | string;
  percent?: number | null;
  message?: string;
  downloadedBytes?: number;
  totalBytes?: number | null;
};

type NativeUpdaterBridge = {
  getVersion: () => Promise<string>;
  checkForUpdates: () => Promise<any>;
  installUpdate: () => Promise<any>;
  openUpdate?: (url: string) => Promise<boolean>;
  onUpdateProgress?: (callback: (payload: UpdateProgress) => void) => (() => void) | void;
};

declare global {
  interface Window {
    epsDesktop?: NativeUpdaterBridge;
    epsAndroid?: NativeUpdaterBridge;
  }
}

export const DesktopUpdatePanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [progress, setProgress] = useState<UpdateProgress | null>(null);

  const bridge = useMemo<NativeUpdaterBridge | null>(() => window.epsDesktop || window.epsAndroid || null, []);
  const platform = window.epsAndroid && !window.epsDesktop ? 'Android' : 'Windows';

  useEffect(() => {
    if (bridge) bridge.getVersion().then(setVersion).catch(() => setVersion(null));
    const cleanup = bridge?.onUpdateProgress?.((payload) => setProgress(payload));
    const handleOpen = () => setOpen(true);
    window.addEventListener('topik:open-updates', handleOpen);
    return () => {
      window.removeEventListener('topik:open-updates', handleOpen);
      if (typeof cleanup === 'function') cleanup();
    };
  }, [bridge]);

  if (!bridge) return null;

  const check = async () => {
    if (checking || installing) return;
    setChecking(true);
    setResult(null);
    setProgress(null);
    try {
      setResult(await bridge.checkForUpdates());
    } finally {
      setChecking(false);
    }
  };

  const install = async () => {
    if (installing) return;
    setInstalling(true);
    setProgress({ stage: 'downloading', percent: 0, message: 'Preparing update…' });
    try {
      const next = await bridge.installUpdate();
      if (!next?.ok) {
        setProgress({ stage: 'error', percent: null, message: next?.error || 'Update failed.' });
        setInstalling(false);
      }
    } catch (error: any) {
      setProgress({ stage: 'error', percent: null, message: error?.message || 'Update failed.' });
      setInstalling(false);
    }
  };

  if (!open) return null;

  const progressPercent = typeof progress?.percent === 'number' ? Math.max(0, Math.min(100, progress.percent)) : null;
  const installingStage = progress?.stage === 'installing';

  return (
    <div className="studio-modal-layer fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="App Updates" onMouseDown={(event) => { if (event.target === event.currentTarget && !installing) setOpen(false); }}>
      <div className="studio-modal-panel max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-[28px] border border-white/80 bg-white/95 p-5 shadow-[0_30px_100px_rgba(15,23,42,0.22)] backdrop-blur-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xl font-black text-slate-950">MT EPS TOPIK</div>
            <div className="mt-1 text-sm font-bold text-slate-500">{platform} · Installed version: {version || 'Unknown'}</div>
          </div>
          <button type="button" onClick={() => !installing && setOpen(false)} disabled={installing} className="rounded-full bg-slate-100 p-2 text-slate-600 transition hover:bg-slate-200 disabled:opacity-40">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {!installing && (
          <button
            type="button"
            onClick={check}
            disabled={checking}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-600 px-4 py-4 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/10 transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:bg-slate-300"
          >
            <ArrowPathIcon className={`h-5 w-5 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking…' : 'Check for Updates'}
          </button>
        )}

        {installing && progress && (
          <div className={`mt-5 rounded-2xl border p-4 ${progress.stage === 'error' ? 'border-rose-100 bg-rose-50' : 'border-indigo-100 bg-indigo-50/80'}`}>
            <div className="flex items-center justify-between gap-3">
              <div className={`text-sm font-black ${progress.stage === 'error' ? 'text-rose-700' : 'text-indigo-800'}`}>
                {progress.message || 'Updating…'}
              </div>
              {installingStage && <CheckCircleIcon className="h-5 w-5 text-emerald-600" />}
            </div>
            {progressPercent !== null && progress.stage !== 'error' && (
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/80">
                <div className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-cyan-500 transition-all duration-300" style={{ width: `${progressPercent}%` }} />
              </div>
            )}
            <div className="mt-2 text-[11px] font-semibold leading-relaxed text-slate-500">
              {platform === 'Windows'
                ? 'The installer is downloaded inside the app, SHA-256 verified, then the app closes, installs, and restarts.'
                : 'The APK is downloaded and SHA-256 verified. Android will show its system install confirmation before replacing the app.'}
            </div>
          </div>
        )}

        {!installing && result && (
          <div className={`mt-4 rounded-2xl p-4 text-sm font-bold ${result.ok ? (result.available ? 'bg-indigo-50 text-indigo-800' : 'bg-emerald-50 text-emerald-800') : 'bg-rose-50 text-rose-700'}`}>
            {!result.ok ? (
              <div>{result.error || 'Update check failed.'}</div>
            ) : result.available ? (
              <>
                <div>New {platform} version {result.latest} is available.</div>
                {Array.isArray(result.notes) && result.notes.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs font-semibold">
                    {result.notes.slice(0, 7).map((note: string, index: number) => <li key={index}>{note}</li>)}
                  </ul>
                )}
                <button
                  type="button"
                  onClick={install}
                  className="mt-4 w-full rounded-xl bg-indigo-700 px-3 py-3 text-xs font-extrabold text-white shadow-sm"
                >
                  Update Now · Download, Verify & Install
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2"><CheckCircleIcon className="h-5 w-5" /> MT EPS TOPIK {result.current} is up to date.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
