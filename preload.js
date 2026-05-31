'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Renderer uchun xavfsiz API. nodeIntegration o'chirilgan, faqat shu yo'l ochiq.
contextBridge.exposeInMainWorld('cyber', {
  // Oyna boshqaruvi
  win: {
    minimize: () => ipcRenderer.send('win:minimize'),
    maximize: () => ipcRenderer.send('win:maximize'),
    close: () => ipcRenderer.send('win:close'),
    isMaximized: () => ipcRenderer.invoke('win:isMaximized'),
    onState: (cb) => ipcRenderer.on('window:state', (e, s) => cb(s)),
  },

  // Doimiy saqlash (xatcho'plar, tarix, sozlamalar)
  store: {
    get: (key) => ipcRenderer.invoke('store:get', key),
    set: (key, value) => ipcRenderer.invoke('store:set', key, value),
  },

  // Tizim
  app: {
    version: () => ipcRenderer.invoke('app:version'),
    openExternal: (url) => ipcRenderer.send('shell:openExternal', url),
  },

  // Yangi tab so'rovlari (webview ichidan target=_blank / kontekst menyu)
  onOpenUrl: (cb) => ipcRenderer.on('tab:openUrl', (e, url) => cb(url)),

  // Mavzu
  theme: {
    set: (mode) => ipcRenderer.send('theme:set', mode),
  },

  // Yuklamalar
  downloads: {
    control: (id, action) => ipcRenderer.invoke('download:control', { id, action }),
    showInFolder: (savePath) => ipcRenderer.send('download:showInFolder', savePath),
    onStarted: (cb) => ipcRenderer.on('download:started', (e, d) => cb(d)),
    onUpdated: (cb) => ipcRenderer.on('download:updated', (e, d) => cb(d)),
    onDone: (cb) => ipcRenderer.on('download:done', (e, d) => cb(d)),
  },
});
