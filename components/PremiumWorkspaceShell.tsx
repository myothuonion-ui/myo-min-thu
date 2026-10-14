import React from 'react';
import {
  AdjustmentsHorizontalIcon,
  AcademicCapIcon,
  BookOpenIcon,
  PlusIcon,
  SpeakerWaveIcon,
  PaperAirplaneIcon,
} from '@heroicons/react/24/outline';

export type Workspace = 'generator' | 'library' | 'listening' | 'auto' | 'knowledge' | 'settings';

const navItems: Array<{
  id: Workspace;
  label: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}> = [
  { id: 'library', label: 'Library', icon: BookOpenIcon },
  { id: 'listening', label: 'Listen', icon: SpeakerWaveIcon },
  { id: 'generator', label: 'Create', icon: PlusIcon },
  { id: 'auto', label: 'Auto', icon: PaperAirplaneIcon },
  { id: 'settings', label: 'Settings', icon: AdjustmentsHorizontalIcon },
];

export const PremiumWorkspaceShell: React.FC<{ active: Workspace; onChange: (workspace: Workspace) => void }> = ({ active, onChange }) => {
  const openWorkspace = (workspace: Workspace) => {
    window.dispatchEvent(new CustomEvent('topik:workspace-changed', { detail: workspace }));
    onChange(workspace);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="balance-studio" data-ui-design="balance-studio">
      <header className="studio-appbar">
        <div className="studio-appbrand"><img src={`${import.meta.env.BASE_URL}brand/mt-logo.png`} alt="MT logo" /><span>MT EPS TOPIK</span></div>
        <div className="flex gap-2"><button type="button" onClick={() => openWorkspace('knowledge')} aria-label="Knowledge" title="Knowledge"><AcademicCapIcon className="h-5 w-5" /></button><button type="button" onClick={() => openWorkspace('settings')} aria-label="Open Settings" title="Settings"><AdjustmentsHorizontalIcon className="h-5 w-5" /></button></div>
      </header>
      <nav className="premium-bottom-nav fixed inset-x-0 bottom-0 z-[70]" aria-label="Workspace navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const selected = active === item.id;
          const isCreate = item.id === 'generator';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => openWorkspace(item.id)}
              aria-current={selected ? 'page' : undefined}
              className={`ink-nav-item ${isCreate ? 'ink-nav-create' : ''} ${selected ? 'is-active' : ''}`}
            >
              <span className="ink-nav-icon"><Icon className="h-6 w-6" /></span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

