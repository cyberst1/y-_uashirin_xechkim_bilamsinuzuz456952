'use strict';

const {
  app,
  BrowserWindow,
  ipcMain,
  session,
  shell,
  dialog,
  Menu,
  nativeTheme,
} = require('electron');
const path = require('path');
const fs = require('fs');

// ---------------------------------------------------------------------------
// Global holatlar
// ---------------------------------------------------------------------------
let mainWindow = null;
const userDataPath = app.getPath('userData');
const downloadsState = new Map(); // id -> { item, ... }
let downloadCounter = 0;

// Foydalanuvchi sozlamalarini saqlash uchun oddiy JSON store
const storePath = path.join(userDataPath, 'cyberstudy-store.json');

function readStore() {
  try {
    return JSON.parse(fs.readFileSync(storePath, 'utf8'));
  } catch (e) {
    return {};
  }
}

function writeStore(data) {
  try {
    fs.writeFileSync(storePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error('Store yozishda xatolik:', e);
  }
}

// ---------------------------------------------------------------------------
// Asosiy oyna
// ---------------------------------------------------------------------------
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 640,
    minHeight: 480,
    frame: false,
    backgroundColor: '#0f1117',
    titleBarStyle: 'hidden',
    title: 'CyberStudy',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
      spellcheck: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  mainWindow.on('maximize', () => {
    mainWindow.webContents.send('window:state', { maximized: true });
  });
  mainWindow.on('unmaximize', () => {
    mainWindow.webContents.send('window:state', { maximized: false });
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Tashqi yangi oyna so'rovlarini tab sifatida ochish uchun renderer'ga uzatamiz
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

// ---------------------------------------------------------------------------
// Webview ichidagi web-contents'larni boshqarish (yangi oyna -> yangi tab,
// kontekst menyu)
// ---------------------------------------------------------------------------
function setupWebContents() {
  app.on('web-contents-created', (event, contents) => {
    if (contents.getType() !== 'webview') return;

    // window.open / target=_blank -> renderer'ga yangi tab sifatida uzatamiz
    contents.setWindowOpenHandler(({ url }) => {
      if (mainWindow) mainWindow.webContents.send('tab:openUrl', url);
      return { action: 'deny' };
    });

    // O'ng tugma kontekst menyusi
    contents.on('context-menu', (e, params) => {
      const tpl = [];
      if (params.linkURL) {
        tpl.push({
          label: 'Havolani yangi tabda ochish',
          click: () => mainWindow && mainWindow.webContents.send('tab:openUrl', params.linkURL),
        });
        tpl.push({
          label: 'Havoladan nusxa olish',
          click: () => require('electron').clipboard.writeText(params.linkURL),
        });
        tpl.push({ type: 'separator' });
      }
      if (params.mediaType === 'image') {
        tpl.push({
          label: 'Rasmni yangi tabda ochish',
          click: () => mainWindow && mainWindow.webContents.send('tab:openUrl', params.srcURL),
        });
        tpl.push({ type: 'separator' });
      }
      if (params.isEditable) {
        tpl.push({ role: 'cut', label: 'Kesish' });
        tpl.push({ role: 'copy', label: 'Nusxa olish' });
        tpl.push({ role: 'paste', label: "Qo'yish" });
        tpl.push({ role: 'selectAll', label: 'Hammasini belgilash' });
      } else if (params.selectionText) {
        tpl.push({ role: 'copy', label: 'Nusxa olish' });
        tpl.push({
          label: `"${params.selectionText.slice(0, 20)}..." ni qidirish`,
          click: () => {
            const q = encodeURIComponent(params.selectionText);
            mainWindow && mainWindow.webContents.send('tab:openUrl', `https://www.google.com/search?q=${q}`);
          },
        });
      }
      if (tpl.length) tpl.push({ type: 'separator' });
      tpl.push({ label: 'Orqaga', click: () => contents.navigationHistory.canGoBack() && contents.navigationHistory.goBack() });
      tpl.push({ label: 'Oldinga', click: () => contents.navigationHistory.canGoForward() && contents.navigationHistory.goForward() });
      tpl.push({ label: 'Yangilash', click: () => contents.reload() });
      tpl.push({ type: 'separator' });
      tpl.push({ label: 'Tekshirish (Inspect)', click: () => contents.inspectElement(params.x, params.y) });

      Menu.buildFromTemplate(tpl).popup({ window: mainWindow });
    });
  });
}

// ---------------------------------------------------------------------------
// Yuklamalar (Downloads)
// ---------------------------------------------------------------------------
function setupDownloads() {
  session.defaultSession.on('will-download', (event, item) => {
    const id = ++downloadCounter;
    downloadsState.set(id, item);

    const payload = {
      id,
      filename: item.getFilename(),
      url: item.getURL(),
      totalBytes: item.getTotalBytes(),
      startTime: Date.now(),
      state: 'progressing',
    };
    if (mainWindow) mainWindow.webContents.send('download:started', payload);

    item.on('updated', (e, state) => {
      if (!mainWindow) return;
      mainWindow.webContents.send('download:updated', {
        id,
        state,
        receivedBytes: item.getReceivedBytes(),
        totalBytes: item.getTotalBytes(),
        paused: item.isPaused(),
      });
    });

    item.once('done', (e, state) => {
      if (!mainWindow) return;
      mainWindow.webContents.send('download:done', {
        id,
        state,
        savePath: item.getSavePath(),
        filename: item.getFilename(),
      });
      downloadsState.delete(id);
    });
  });
}

// ---------------------------------------------------------------------------
// IPC — Oyna boshqaruvi
// ---------------------------------------------------------------------------
ipcMain.on('win:minimize', () => mainWindow && mainWindow.minimize());
ipcMain.on('win:maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on('win:close', () => mainWindow && mainWindow.close());
ipcMain.handle('win:isMaximized', () => mainWindow && mainWindow.isMaximized());

// ---------------------------------------------------------------------------
// IPC — Store (sozlamalar, xatcho'plar, tarix)
// ---------------------------------------------------------------------------
ipcMain.handle('store:get', (e, key) => {
  const data = readStore();
  return key ? data[key] : data;
});
ipcMain.handle('store:set', (e, key, value) => {
  const data = readStore();
  data[key] = value;
  writeStore(data);
  return true;
});

// ---------------------------------------------------------------------------
// IPC — Tizim
// ---------------------------------------------------------------------------
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.on('shell:openExternal', (e, url) => {
  if (typeof url === 'string' && /^https?:|^mailto:/.test(url)) {
    shell.openExternal(url);
  }
});

ipcMain.handle('download:control', (e, { id, action }) => {
  const item = downloadsState.get(id);
  if (!item) return false;
  if (action === 'pause') item.pause();
  else if (action === 'resume') item.resume();
  else if (action === 'cancel') item.cancel();
  return true;
});

ipcMain.on('download:showInFolder', (e, savePath) => {
  if (savePath) shell.showItemInFolder(savePath);
});

ipcMain.on('theme:set', (e, theme) => {
  // 'system' | 'light' | 'dark'
  nativeTheme.themeSource = theme || 'system';
});

// ---------------------------------------------------------------------------
// Hayot davri
// ---------------------------------------------------------------------------
app.whenReady().then(() => {
  setupDownloads();
  setupWebContents();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Yagona nusxa
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}
