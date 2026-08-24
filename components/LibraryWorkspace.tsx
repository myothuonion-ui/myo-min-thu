import React from 'react';
import { DatabaseSourcePanel } from './DatabaseSourcePanel';

export const LibraryWorkspace: React.FC = () => (
  <div className="studio-workspace-page ink-library" role="region" aria-label="Library">
    <section className="studio-workspace-panel w-full max-w-6xl">
      <DatabaseSourcePanel embedded />
    </section>
  </div>
);
