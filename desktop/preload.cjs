const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('epsDesktop', {
  getVersion: () => ipcRenderer.invoke('eps:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('eps:check-updates'),
  installUpdate: () => ipcRenderer.invoke('eps:install-update'),
  openUpdate: (url) => ipcRenderer.invoke('eps:open-update', url),
  onUpdateProgress: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('eps:update-progress', handler);
    return () => ipcRenderer.removeListener('eps:update-progress', handler);
  },
});
