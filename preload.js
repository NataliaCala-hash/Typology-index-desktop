const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('typologyDesktop', {
  synthesizeSpeech: (payload) => ipcRenderer.invoke('tts:synthesize', payload),
  exportFile: (payload) => ipcRenderer.invoke('file:export', payload)
});