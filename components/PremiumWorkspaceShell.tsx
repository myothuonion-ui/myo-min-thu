import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AcademicCapIcon,
  ArrowPathIcon,
  CircleStackIcon,
  Cog6ToothIcon,
  DocumentTextIcon,
  HomeIcon,
  SpeakerWaveIcon,
  SparklesIcon,
} from '@heroicons/react/24/solid';
import { getContentBankStatus, type ContentBankStatus } from '../services/contentBankService';

type Workspace = 'generator' | 'database' | 'knowledge' | 'listening' | 'content';

const navItems: Array<{
  id: Workspace;
  label: string;
  subtitle: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}> = [
  { id: 'generator', label: 'Generator', subtitle: 'Manual text & photo', icon: SparklesIcon },
  { id: 'database', label: 'DB Source', subtitle: 'Chapter 1–60', icon: CircleStackIcon },
  { id: 'knowledge', label: 'Knowledge', subtitle: 'Official source bank', icon: AcademicCapIcon },
  { id: 'listening', label: 'Listening', subtitle: 'Question + audio', icon: SpeakerWaveIcon },
  { id: 'content', label: 'Content Bank', subtitle: 'Review & save drafts', icon: DocumentTextIcon },
];

export const PremiumWorkspaceShell: React.FC = () => {
  const [active, setActive] = useState<Workspace>('generator');
  const [status, setStatus] = useState<ContentBankStatus | null>(null);
  const [version, setVersion] = useState('');

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await getContentBankStatus());
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    refreshStatus();
    const updater = window.epsDesktop || window.epsAndroid;
    updater?.getVersion().then(setVersion).catch(() => setVersion(''));
    const onAuth = () => refreshStatus();
    window.addEventListener('topik:admin-auth-changed', onAuth);
    return () => window.removeEventListener('topik:admin-auth-changed', onAuth);
  }, [refreshStatus]);

  const connectionLabel = useMemo(() => {
    if (status?.authorized) return 'Admin verified';
    if (status?.authenticated) return 'Auth connected';
    if (status?.configured) return 'Supabase online';
    return 'Connecting…';
  }, [status]);

  const openWorkspace = (workspace: Workspace) => {
    setActive(workspace);
    if (workspace === 'generator') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const events: Record<Exclude<Workspace, 'generator'>, string> = {
      database: 'topik:open-db-source',
      knowledge: 'topik:open-knowledge',
      listening: 'topik:open-listening',
      content: 'topik:open-content-bank',
    };
    window.dispatchEvent(new CustomEvent(events[workspace]));
  };

  return (
    <>
    <aside className="premium-sidebar fixed inset-y-0 left-0 z-[65] flex w-[236px] flex-col border-r border-white/70 bg-white/70 px-3 py-4 shadow-[20px_0_60px_rgba(36,34,74,0.08)] backdrop-blur-2xl">
      <div className="premium-brand-card mb-4 rounded-[22px] border border-white/80 bg-white/75 p-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 text-base font-black text-white shadow-lg shadow-indigo-500/20">MT</div>
          <div className="premium-sidebar-copy min-w-0">
            <div className="truncate text-sm font-black tracking-tight text-slate-950">MT EPS TOPIK</div>
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">AI Content Studio</div>
          </div>
        </div>
        <div className="premium-sidebar-copy mt-3 flex items-center justify-between rounded-xl bg-slate-950/[0.035] px-3 py-2">
          <span className="text-[10px] font-extrabold text-slate-500">CONTENT FACTORY</span>
          <span className="rounded-full bg-indigo-50 px-2 py-1 text-[9px] font-black text-indigo-600">{version ? `v${version}` : 'APP'}</span>
        </div>
      </div>

      <div className="premium-sidebar-copy mb-2 px-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Workspace</div>
      <nav className="space-y-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const selected = active === item.id;
          return (
            <button key={item.id} type="button" onClick={() => openWorkspace(item.id)} className={`group flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left transition-all duration-200 ${selected ? 'border-indigo-100 bg-gradient-to-r from-indigo-50 via-violet-50 to-cyan-50 text-indigo-700 shadow-sm' : 'border-transparent text-slate-600 hover:border-white hover:bg-white/80 hover:text-slate-950 hover:shadow-sm'}`}>
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${selected ? 'bg-white text-indigo-600 shadow-sm' : 'bg-slate-900/[0.04] text-slate-500 group-hover:bg-white'}`}><Icon className="h-5 w-5" /></div>
              <div className="premium-sidebar-copy min-w-0">
                <div className="text-sm font-extrabold leading-tight">{item.label}</div>
                <div className="mt-0.5 truncate text-[10px] font-semibold text-slate-400">{item.subtitle}</div>
              </div>
            </button>
          );
        })}
      </nav>

      <div className="mt-auto space-y-2">
        <div className="premium-sidebar-copy rounded-2xl border border-white/80 bg-white/70 p-3 shadow-sm">
          <div className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${status?.configured ? 'bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.10)]' : 'bg-amber-400'}`} />
            <div className="text-[11px] font-black text-slate-700">{connectionLabel}</div>
          </div>
          {status?.email && <div className="mt-1 truncate pl-[18px] text-[9px] font-semibold text-slate-400">{status.email}</div>}
        </div>

        <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('topik:open-settings', { detail: 'account' }))} className="flex w-full items-center gap-3 rounded-2xl border border-transparent px-3 py-3 text-slate-600 transition hover:border-white hover:bg-white/80 hover:text-slate-950 hover:shadow-sm">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900/[0.04]"><Cog6ToothIcon className="h-5 w-5" /></div>
          <div className="premium-sidebar-copy text-sm font-extrabold">Settings</div>
        </button>

        <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('topik:open-updates'))} className="flex w-full items-center gap-3 rounded-2xl border border-transparent px-3 py-3 text-slate-500 transition hover:border-white hover:bg-white/80 hover:text-slate-950 hover:shadow-sm">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900/[0.04]"><ArrowPathIcon className="h-5 w-5" /></div>
          <div className="premium-sidebar-copy text-sm font-extrabold">App Updates</div>
        </button>

        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="premium-home-shortcut hidden w-full items-center justify-center rounded-xl py-2 text-slate-400 hover:text-indigo-600" aria-label="Generator home">
          <HomeIcon className="h-5 w-5" />
        </button>
      </div>
    </aside>

    <nav className="premium-mobile-nav fixed inset-x-2 bottom-2 z-[70] hidden items-center gap-0.5 overflow-hidden rounded-2xl border border-white/80 bg-white/90 p-1.5 shadow-[0_18px_50px_rgba(15,23,42,0.20)] backdrop-blur-2xl" aria-label="Workspace navigation">
      {navItems.map((item) => {
        const Icon = item.icon;
        const selected = active === item.id;
        return (
          <button key={item.id} type="button" onClick={() => openWorkspace(item.id)} className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[9px] font-extrabold transition ${selected ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'}`}>
            <Icon className="h-5 w-5" />
            <span>{item.id === 'database' ? 'Official' : item.label}</span>
          </button>
        );
      })}
      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('topik:open-settings', { detail: 'account' }))} className="flex min-w-[62px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[9px] font-extrabold text-slate-500">
        <Cog6ToothIcon className="h-5 w-5" />
        <span>Settings</span>
      </button>
    </nav>
    </>
  );
};
