const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mtDesktop', {
  glmChat: (payload) => ipcRenderer.invoke('mt:glm-chat', payload),
  generateImage: (payload) => ipcRenderer.invoke('mt:generate-image', payload),
  secureGet: (key) => ipcRenderer.invoke('mt:secure-get', key),
  secureSet: (key, value) => ipcRenderer.invoke('mt:secure-set', key, value),
  secureRemove: (key) => ipcRenderer.invoke('mt:secure-remove', key),
  openExternal: (url) => ipcRenderer.invoke('mt:open-external', url),
  platform: 'windows'
});
