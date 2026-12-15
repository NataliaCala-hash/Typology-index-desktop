const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('typologyDesktop', {
  loadLibrary: () => ipcRenderer.invoke('library:load'),
  saveLibrary: (state) => ipcRenderer.invoke('library:save', state),
  deletePaper: (paperId) => ipcRenderer.invoke('library:delete-paper', paperId),
  saveAttachment: (payload) => ipcRenderer.invoke('library:save-attachment', payload),
  exportFile: (payload) => ipcRenderer.invoke('dialog:export-file', payload),
  getSavedPapers: () => ipcRenderer.invoke('get-saved-papers'),
  detectR: () => ipcRenderer.invoke('r:detect'),
  runRScript: (code) => ipcRenderer.invoke('r:run', code),
  openInRStudio: (payload) => ipcRenderer.invoke('r:open-rstudio', payload),
  onPaperIngested: (callback) => {
    ipcRenderer.removeAllListeners('paper-ingested');
    ipcRenderer.on('paper-ingested', (_event, record) => callback(record));
  }
});