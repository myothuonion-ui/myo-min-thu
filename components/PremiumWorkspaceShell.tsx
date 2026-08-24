import React from 'react';
import {
  AdjustmentsHorizontalIcon,
  AcademicCapIcon,
  BookOpenIcon,
  PlusIcon,
  SpeakerWaveIcon,
} from '@heroicons/react/24/outline';

export type Workspace = 'generator' | 'library' | 'listening' | 'knowledge' | 'settings';

const navItems: Array<{
  id: Workspace;
  label: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}> = [
  { id: 'library', label: 'Library', icon: BookOpenIcon },
  { id: 'listening', label: 'Listen', icon: SpeakerWaveIcon },
  { id: 'generator', label: 'Create', icon: PlusIcon },
  { id: 'knowledge', label: 'Knowledge', icon: AcademicCapIcon },
  { id: 'settings', label: 'Settings', icon: AdjustmentsHorizontalIcon },
];

export const PremiumWorkspaceShell: React.FC<{ active: Workspace; onChange: (workspace: Workspace) => void }> = ({ active, onChange }) => {
  const openWorkspace = (workspace: Workspace) => {
    window.dispatchEvent(new CustomEvent('topik:workspace-changed', { detail: workspace }));
    onChange(workspace);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="ink-studio" data-ui-design="ink-studio">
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
