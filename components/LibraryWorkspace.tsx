import React from 'react';
import { BookOpenIcon, AcademicCapIcon } from '@heroicons/react/24/solid';
import { DatabaseSourcePanel } from './DatabaseSourcePanel';
import { KnowledgeImportPanel } from './KnowledgeImportPanel';

export type LibraryTab = 'official' | 'knowledge';

export const LibraryWorkspace: React.FC<{
  tab: LibraryTab;
  onChange: (tab: LibraryTab) => void;
}> = ({ tab, onChange }) => (
  <div className="studio-workspace-page ink-library" role="region" aria-label="Library">
    <section className="studio-workspace-panel w-full max-w-6xl">
      <div className="ink-library-tabs grid grid-cols-2 border-b-2 border-[#1b1a18]">
        <button type="button" onClick={() => onChange('official')} aria-pressed={tab === 'official'} className={`flex items-center justify-center gap-2 px-4 py-3 text-sm font-black ${tab === 'official' ? 'bg-[#1b1a18] text-[#fff8eb]' : 'bg-transparent text-[#695d51]'}`}>
          <BookOpenIcon className="h-5 w-5" /> Official Data & Generator Input
        </button>
        <button type="button" onClick={() => onChange('knowledge')} aria-pressed={tab === 'knowledge'} className={`flex items-center justify-center gap-2 px-4 py-3 text-sm font-black ${tab === 'knowledge' ? 'bg-[#1b1a18] text-[#fff8eb]' : 'bg-transparent text-[#695d51]'}`}>
          <AcademicCapIcon className="h-5 w-5" /> Knowledge Import
        </button>
      </div>
      <section hidden={tab !== 'official'}><DatabaseSourcePanel embedded hideHeader /></section>
      <section hidden={tab !== 'knowledge'}><KnowledgeImportPanel embedded hideHeader /></section>
    </section>
  </div>
);
