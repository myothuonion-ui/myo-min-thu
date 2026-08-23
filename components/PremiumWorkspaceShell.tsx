import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowPathIcon,
  BookOpenIcon,
  Cog6ToothIcon,
  DocumentTextIcon,
  SpeakerWaveIcon,
  SparklesIcon,
} from '@heroicons/react/24/solid';
import { getContentBankStatus, type ContentBankStatus } from '../services/contentBankService';

export type Workspace = 'generator' | 'library' | 'listening' | 'content' | 'settings';

const navItems: Array<{
  id: Workspace;
  label: string;
  subtitle: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}> = [
  { id: 'generator', label: 'Generator', subtitle: 'Text, image and cards', icon: SparklesIcon },
  { id: 'library', label: 'Library', subtitle: 'Official data · Chapter 1–60', icon: BookOpenIcon },
  { id: 'listening', label: 'Listening', subtitle: 'Question, transcript and audio', icon: SpeakerWaveIcon },
  { id: 'content', label: 'Content', subtitle: 'Review and save drafts', icon: DocumentTextIcon },
  { id: 'settings', label: 'Settings', subtitle: 'Account, API, voices and brand', icon: Cog6ToothIcon },
];

const workspaceCopy: Record<Workspace, { title: string; subtitle: string }> = {
  generator: { title: 'Generator', subtitle: 'Create, review and fit every card before export' },
  library: { title: 'Library', subtitle: 'Official Data, Generator Input and verified knowledge' },
  listening: { title: 'Listening', subtitle: 'Draft the question first, then approve and generate audio' },
  content: { title: 'Content Bank', subtitle: 'Your explicitly saved editable drafts' },
  settings: { title: 'Settings', subtitle: 'Admin account, API credentials, voices and watermark' },
};

export const PremiumWorkspaceShell: React.FC<{ active: Workspace; onChange: (workspace: Workspace) => void }> = ({ active, onChange }) => {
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
    onChange(workspace);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="ink-studio" data-ui-design="ink-studio">
    <aside className="premium-sidebar fixed inset-y-0 left-0 z-[65] flex w-[220px] flex-col border-r-4 border-[#e5523b] bg-[#171411] px-3 py-4 text-[#fff8eb] shadow-[18px_0_50px_rgba(25,20,16,0.14)]">
      <div className="premium-brand-card mb-5 border-b border-[#5b5147] px-1 pb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center bg-[#e5523b] text-base font-black text-[#171411]">MT</div>
          <div className="premium-sidebar-copy min-w-0">
            <div className="truncate text-sm font-black tracking-tight text-[#fff8eb]">MT EPS TOPIK</div>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#baad9e]">Ink Studio</div>
          </div>
        </div>
        <div className="premium-sidebar-copy mt-3 flex items-center justify-between border-t border-[#3d3731] pt-3">
          <span className="text-[10px] font-extrabold text-[#baad9e]">ADMIN CONTENT STUDIO</span>
          <span className="bg-[#fff8eb] px-2 py-1 text-[9px] font-black text-[#171411]">{version ? `v${version}` : 'APP'}</span>
        </div>
      </div>

      <div className="premium-sidebar-copy mb-2 px-2 text-[10px] font-black uppercase tracking-[0.2em] text-[#8f8378]">Workspace</div>
      <nav className="space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const selected = active === item.id;
          return (
            <button key={item.id} type="button" onClick={() => openWorkspace(item.id)} className={`group flex w-full items-center gap-3 border-l-4 px-3 py-3 text-left transition-colors ${selected ? 'border-[#e5523b] bg-[#fff8eb] text-[#171411]' : 'border-transparent text-[#c8bbab] hover:border-[#6c6055] hover:bg-[#25211d] hover:text-white'}`}>
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center transition ${selected ? 'text-[#d7432e]' : 'text-[#9d9185]'}`}><Icon className="h-5 w-5" /></div>
              <div className="premium-sidebar-copy min-w-0">
                <div className="text-sm font-extrabold leading-tight">{item.label}</div>
                <div className={`mt-0.5 truncate text-[10px] font-semibold ${selected ? 'text-[#6f6256]' : 'text-[#887c71]'}`}>{item.subtitle}</div>
              </div>
            </button>
          );
        })}
      </nav>

      <div className="mt-auto space-y-2">
        <div className="premium-sidebar-copy border-l-4 border-[#e5523b] bg-[#24201c] p-3">
          <div className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${status?.configured ? 'bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.10)]' : 'bg-amber-400'}`} />
            <div className="text-[11px] font-black text-[#fff8eb]">{connectionLabel}</div>
          </div>
          {status?.email && <div className="mt-1 truncate pl-[18px] text-[9px] font-semibold text-[#9d9185]">{status.email}</div>}
        </div>

        <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('topik:open-updates'))} className="flex w-full items-center gap-3 border-l-4 border-transparent px-3 py-3 text-[#a99c90] transition hover:border-[#e5523b] hover:bg-[#25211d] hover:text-white">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center"><ArrowPathIcon className="h-5 w-5" /></div>
          <div className="premium-sidebar-copy text-sm font-extrabold">App Updates</div>
        </button>
      </div>
    </aside>

    <header className="ink-appbar fixed left-[220px] right-0 top-0 z-[64] flex h-[76px] items-center gap-3 border-b-4 border-[#e5523b] bg-[#171411] px-5 text-[#fff8eb]">
      <div className="ink-mobile-mark hidden h-10 w-10 items-center justify-center bg-[#e5523b] text-sm font-black text-[#171411]">MT</div>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-black tracking-tight">{workspaceCopy[active].title}</h1>
        <p className="truncate text-[11px] font-semibold text-[#bcae9f]">{workspaceCopy[active].subtitle}</p>
      </div>
      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('topik:open-updates'))} className="flex h-10 w-10 items-center justify-center border border-[#65594e] text-[#fff8eb]" aria-label="App updates"><ArrowPathIcon className="h-5 w-5" /></button>
    </header>

    <nav className="premium-mobile-nav fixed inset-x-0 bottom-0 z-[70] hidden items-center gap-0 border-t-4 border-[#e5523b] bg-[#171411] p-0 shadow-[0_-12px_34px_rgba(23,20,17,0.22)]" aria-label="Workspace navigation">
      {navItems.map((item) => {
        const Icon = item.icon;
        const selected = active === item.id;
        return (
          <button key={item.id} type="button" onClick={() => openWorkspace(item.id)} className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2.5 text-[9px] font-extrabold transition-colors ${selected ? 'bg-[#e5523b] text-[#171411]' : 'text-[#c8bbab]'}`}>
            <Icon className="h-5 w-5" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
    </div>
  );
};
