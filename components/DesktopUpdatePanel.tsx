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
    if (!window.epsDesktop) return;
    window.epsDesktop.getVersion().then(setVersion).catch(() => setVersion(null));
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

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed left-4 top-20 z-40 rounded-full bg-slate-900 px-4 py-3 text-xs font-extrabold text-white shadow-xl"
      >
        MT EPS TOPIK {version ? `v${version}` : ''}
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xl font-black text-slate-900">MT EPS TOPIK</div>
            <div className="mt-1 text-sm font-bold text-slate-500">Installed version: {version || 'Unknown'}</div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-600">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={check}
          disabled={checking}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-4 text-sm font-extrabold text-white disabled:bg-slate-300"
        >
          <ArrowPathIcon className={`h-5 w-5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking…' : 'Check for Updates'}
        </button>

        {result && (
          <div className={`mt-4 rounded-xl p-4 text-sm font-bold ${result.ok ? (result.available ? 'bg-indigo-50 text-indigo-800' : 'bg-emerald-50 text-emerald-800') : 'bg-rose-50 text-rose-700'}`}>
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
                    className="mt-4 w-full rounded-lg bg-indigo-700 px-3 py-3 text-xs font-extrabold text-white"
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
