import React, { useEffect, useState } from 'react';
import { ArrowPathIcon, XMarkIcon } from '@heroicons/react/24/solid';

declare global {
  interface Window {
    epsDesktop?: {
      getVersion: () => Promise<string>;
      checkForUpdates: () => Promise<any>;
      openUpdate: (url: string) => Promise<boolean>;
    };
  }
}

export const DesktopUpdatePanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    if (window.epsDesktop) window.epsDesktop.getVersion().then(setVersion).catch(() => setVersion(null));
    const handleOpen = () => setOpen(true);
    window.addEventListener('topik:open-updates', handleOpen);
    return () => window.removeEventListener('topik:open-updates', handleOpen);
  }, []);

  if (!window.epsDesktop) return null;

  const check = async () => {
    if (checking) return;
    setChecking(true);
    setResult(null);
    try {
      setResult(await window.epsDesktop!.checkForUpdates());
    } finally {
      setChecking(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-md">
      <div className="w-full max-w-md overflow-hidden rounded-[28px] border border-white/80 bg-white/92 p-5 shadow-[0_30px_100px_rgba(15,23,42,0.22)] backdrop-blur-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xl font-black text-slate-950">MT EPS TOPIK</div>
            <div className="mt-1 text-sm font-bold text-slate-500">Installed version: {version || 'Unknown'}</div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-600 transition hover:bg-slate-200">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={check}
          disabled={checking}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-600 px-4 py-4 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/10 transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:bg-slate-300"
        >
          <ArrowPathIcon className={`h-5 w-5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking…' : 'Check for Updates'}
        </button>

        {result && (
          <div className={`mt-4 rounded-2xl p-4 text-sm font-bold ${result.ok ? (result.available ? 'bg-indigo-50 text-indigo-800' : 'bg-emerald-50 text-emerald-800') : 'bg-rose-50 text-rose-700'}`}>
            {!result.ok ? (
              <div>{result.error || 'Update check failed.'}</div>
            ) : result.available ? (
              <>
                <div>New version {result.latest} is available.</div>
                {Array.isArray(result.notes) && result.notes.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs font-semibold">
                    {result.notes.slice(0, 7).map((note: string, index: number) => <li key={index}>{note}</li>)}
                  </ul>
                )}
                {result.windowsUrl && (
                  <button
                    type="button"
                    onClick={() => window.epsDesktop!.openUpdate(result.windowsUrl)}
                    className="mt-4 w-full rounded-xl bg-indigo-700 px-3 py-3 text-xs font-extrabold text-white"
                  >
                    Download Update
                  </button>
                )}
              </>
            ) : (
              <div>MT EPS TOPIK {result.current} is up to date.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
