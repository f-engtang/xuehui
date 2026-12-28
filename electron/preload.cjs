const { contextBridge, ipcRenderer } = require('electron');

const version = ipcRenderer.sendSync('app:version');

contextBridge.exposeInMainWorld('xuehuiNative', {
  platform: 'windows',
  version,
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  downloadAndInstall: (info) => ipcRenderer.invoke('update:install', info),
  onEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('update:event', listener);
    return () => ipcRenderer.removeListener('update:event', listener);
  },
});
