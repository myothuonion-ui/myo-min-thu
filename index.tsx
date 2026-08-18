import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AppSettingsPanel } from './components/AppSettingsPanel';
import { DatabaseDraftSaver } from './components/DatabaseDraftSaver';
import { ListeningGeneratorPanel } from './components/ListeningGeneratorPanel';
import { DatabaseSourcePanel } from './components/DatabaseSourcePanel';
import { KnowledgeImportPanel } from './components/KnowledgeImportPanel';
import { DesktopUpdatePanel } from './components/DesktopUpdatePanel';
import { PremiumWorkspaceShell } from './components/PremiumWorkspaceShell';
import { installAndroidUpdaterBridge } from './services/androidNativeUpdater';
import './index.css';
import './premium-shell.css';

installAndroidUpdaterBridge();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <PremiumWorkspaceShell />
    <main className="premium-main">
      <App />
    </main>
    <AppSettingsPanel />
    <DesktopUpdatePanel />
    <DatabaseSourcePanel />
    <KnowledgeImportPanel />
    <ListeningGeneratorPanel />
    <DatabaseDraftSaver />
  </React.StrictMode>
);
