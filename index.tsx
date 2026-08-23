import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AppSettingsPanel } from './components/AppSettingsPanel';
import { DatabaseDraftSaver } from './components/DatabaseDraftSaver';
import { ListeningGeneratorPanel } from './components/ListeningGeneratorPanel';
import { DatabaseSourcePanel } from './components/DatabaseSourcePanel';
import { KnowledgeImportPanel } from './components/KnowledgeImportPanel';
import { DesktopUpdatePanel } from './components/DesktopUpdatePanel';
import { PremiumWorkspaceShell, type Workspace } from './components/PremiumWorkspaceShell';
import { installAndroidUpdaterBridge } from './services/androidNativeUpdater';
import './index.css';
import './premium-shell.css';

installAndroidUpdaterBridge();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

const workspaceEvents: Record<string, Workspace> = {
  'topik:open-db-source': 'database',
  'topik:open-knowledge': 'knowledge',
  'topik:open-listening': 'listening',
  'topik:open-content-bank': 'content',
  'topik:open-settings': 'settings',
  'topik:load-generator-content': 'generator',
};

const StudioRoot: React.FC = () => {
  const [active, setActive] = useState<Workspace>('generator');

  useEffect(() => {
    const cleanups = Object.entries(workspaceEvents).map(([eventName, workspace]) => {
      const handler = () => {
        setActive(workspace);
        window.setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 0);
      };
      window.addEventListener(eventName, handler);
      return () => window.removeEventListener(eventName, handler);
    });
    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);

  return (
    <>
      <PremiumWorkspaceShell active={active} onChange={setActive} />
      <main className="premium-main" data-workspace={active}>
        <section hidden={active !== 'generator'}><App /></section>
        <section hidden={active !== 'database'}><DatabaseSourcePanel embedded /></section>
        <section hidden={active !== 'knowledge'}><KnowledgeImportPanel embedded /></section>
        <section hidden={active !== 'listening'}><ListeningGeneratorPanel embedded /></section>
        <section hidden={active !== 'content'}><DatabaseDraftSaver embedded /></section>
        <section hidden={active !== 'settings'}><AppSettingsPanel embedded /></section>
      </main>
      <DesktopUpdatePanel />
    </>
  );
};

const root = ReactDOM.createRoot(rootElement);
root.render(<React.StrictMode><StudioRoot /></React.StrictMode>);
