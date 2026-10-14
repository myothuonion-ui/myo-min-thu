import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AppSettingsPanel } from './components/AppSettingsPanel';
import { ListeningGeneratorPanel } from './components/ListeningGeneratorPanel';
import { LibraryWorkspace } from './components/LibraryWorkspace';
import { KnowledgeImportPanel } from './components/KnowledgeImportPanel';
import { DesktopUpdatePanel } from './components/DesktopUpdatePanel';
import { PremiumWorkspaceShell, type Workspace } from './components/PremiumWorkspaceShell';
import { installAndroidUpdaterBridge } from './services/androidNativeUpdater';
import { TelegramStudioWorkspace } from './components/TelegramStudioWorkspace';
import './index.css';
import './premium-shell.css';

installAndroidUpdaterBridge();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

const StudioRoot: React.FC = () => {
  const [active, setActive] = useState<Workspace>('generator');

  useEffect(() => {
    const routes: Array<[string, Workspace]> = [
      ['topik:open-db-source', 'library'],
      ['topik:open-knowledge', 'knowledge'],
      ['topik:open-listening', 'listening'],
      ['topik:open-content-bank', 'generator'],
      ['topik:open-settings', 'settings'],
      ['topik:open-auto', 'auto'],
      ['topik:load-generator-content', 'generator'],
    ];
    const cleanups = routes.map(([eventName, workspace]) => {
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
        <section hidden={active !== 'library'}><LibraryWorkspace /></section>
        <section hidden={active !== 'listening'}><ListeningGeneratorPanel embedded /></section>
        <section hidden={active !== 'knowledge'}><KnowledgeImportPanel embedded /></section>
        <section hidden={active !== 'auto'}>{active === 'auto' && <TelegramStudioWorkspace />}</section>
        <section hidden={active !== 'settings'}><AppSettingsPanel embedded /></section>
      </main>
      <DesktopUpdatePanel />
    </>
  );
};

const root = ReactDOM.createRoot(rootElement);
root.render(<React.StrictMode><StudioRoot /></React.StrictMode>);

