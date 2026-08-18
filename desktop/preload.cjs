const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('epsDesktop', {
  getVersion: () => ipcRenderer.invoke('eps:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('eps:check-updates'),
  openUpdate: (url) => ipcRenderer.invoke('eps:open-update', url),
});
