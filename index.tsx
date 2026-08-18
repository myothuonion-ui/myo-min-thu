import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { DatabaseDraftSaver } from './components/DatabaseDraftSaver';
import { ListeningGeneratorPanel } from './components/ListeningGeneratorPanel';
import { DatabaseSourcePanel } from './components/DatabaseSourcePanel';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
    <DatabaseSourcePanel />
    <ListeningGeneratorPanel />
    <DatabaseDraftSaver />
  </React.StrictMode>
);