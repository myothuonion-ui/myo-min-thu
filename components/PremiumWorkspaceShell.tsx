import React from 'react';
import {
  AdjustmentsHorizontalIcon,
  ArrowPathIcon,
  BookOpenIcon,
  PlusIcon,
  RectangleStackIcon,
  SpeakerWaveIcon,
} from '@heroicons/react/24/outline';

export type Workspace = 'generator' | 'library' | 'listening' | 'content' | 'settings';

const navItems: Array<{
  id: Workspace;
  label: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}> = [
  { id: 'generator', label: 'Create', icon: PlusIcon },
  { id: 'library', label: 'Library', icon: BookOpenIcon },
  { id: 'listening', label: 'Listen', icon: SpeakerWaveIcon },
  { id: 'content', label: 'Drafts', icon: RectangleStackIcon },
  { id: 'settings', label: 'Settings', icon: AdjustmentsHorizontalIcon },
];

const workspaceCopy: Record<Workspace, { title: string; subtitle: string }> = {
  generator: { title: 'Generator', subtitle: 'Create and edit cards' },
  library: { title: 'Library', subtitle: 'Official Data, Generator Input and verified knowledge' },
  listening: { title: 'Listening', subtitle: 'Draft the question first, then approve and generate audio' },
  content: { title: 'Drafts', subtitle: 'Your explicitly saved editable drafts' },
  settings: { title: 'Settings', subtitle: 'Admin account, API credentials, voices and watermark' },
};

export const PremiumWorkspaceShell: React.FC<{ active: Workspace; onChange: (workspace: Workspace) => void }> = ({ active, onChange }) => {
  const openWorkspace = (workspace: Workspace) => {
    window.dispatchEvent(new CustomEvent('topik:workspace-changed', { detail: workspace }));
    onChange(workspace);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="ink-studio" data-ui-design="ink-studio">
      <header className="ink-appbar fixed inset-x-0 top-0 z-[64] flex h-[76px] items-center gap-3 border-b-4 border-[#e5523b] bg-[#171411] px-4 text-[#fff8eb] sm:px-6">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center bg-[#e5523b] text-sm font-black text-[#171411]">MT</div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-black tracking-tight">{workspaceCopy[active].title}</h1>
          <p className="truncate text-xs font-semibold text-[#bcae9f]">{workspaceCopy[active].subtitle}</p>
        </div>
        <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('topik:open-updates'))} className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#65594e] text-[#fff8eb]" aria-label="App updates">
          <ArrowPathIcon className="h-6 w-6" />
        </button>
      </header>

      <nav className="premium-bottom-nav fixed inset-x-0 bottom-0 z-[70] flex items-stretch border-t-4 border-[#e5523b] bg-[#171411] shadow-[0_-12px_34px_rgba(23,20,17,0.22)]" aria-label="Workspace navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const selected = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => openWorkspace(item.id)}
              aria-current={selected ? 'page' : undefined}
              className={`ink-nav-item flex min-w-0 flex-1 flex-col items-center justify-center gap-1.5 px-1 font-extrabold transition-colors ${selected ? 'is-active bg-[#e5523b] text-[#171411]' : 'text-[#d2c6b8] hover:bg-[#25211d] hover:text-white'}`}
            >
              <span className="ink-nav-icon flex h-7 w-7 items-center justify-center"><Icon className="h-6 w-6" /></span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
