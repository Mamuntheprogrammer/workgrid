const { contextBridge, ipcRenderer } = require('electron');

const userArg = (process.argv || []).find((arg) => arg.startsWith('--workgrid-user='));
const osUserName = userArg ? userArg.slice('--workgrid-user='.length) : '';

contextBridge.exposeInMainWorld('workgridDesktop', {
  isDesktop: true,
  platform: process.platform,
  osUserName,
  getSettings: () => ipcRenderer.invoke('sync:get-settings'),
  connect: (connectionString) => ipcRenderer.invoke('sync:connect', connectionString),
  disconnect: () => ipcRenderer.invoke('sync:disconnect'),
  pull: () => ipcRenderer.invoke('sync:pull'),
  push: (payload) => ipcRenderer.invoke('sync:push', payload),
});
