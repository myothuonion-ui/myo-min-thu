const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');

const LOCAL_PORT = 38111;
const LOCAL_URL = `http://127.0.0.1:${LOCAL_PORT}`;
const UPDATE_MANIFEST_URL = 'https://raw.githubusercontent.com/myothuonion-ui/mt-eps-topik-releases/main/version.json';

let mainWindow = null;
let serverStarted = false;

function versionParts(value) {
  return String(value || '0.0.0').replace(/^v/i, '').split('.').map((part) => Number.parseInt(part, 10) || 0);
}

function isNewerVersion(latest, current) {
  const a = versionParts(latest);
  const b = versionParts(current);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const left = a[index] || 0;
    const right = b[index] || 0;
    if (left > right) return true;
    if (left < right) return false;
  }
  return false;
}

async function fetchUpdateManifest() {
  const response = await fetch(`${UPDATE_MANIFEST_URL}?t=${Date.now()}`, {
    headers: { 'Cache-Control': 'no-cache' },
  });
  if (!response.ok) throw new Error(`Update server returned ${response.status}`);
  return response.json();
}

async function checkForUpdates() {
  const current = app.getVersion();
  try {
    const manifest = await fetchUpdateManifest();
    const latest = String(manifest?.windowsVersion || manifest?.version || current);
    return {
      ok: true,
      current,
      latest,
      available: isNewerVersion(latest, current),
      notes: Array.isArray(manifest?.notes) ? manifest.notes : [],
      windowsUrl: manifest?.windowsUrl || null,
      publishedAt: manifest?.publishedAt || null,
      channel: manifest?.channel || 'stable',
    };
  } catch (error) {
    return {
      ok: false,
      current,
      latest: current,
      available: false,
      error: error?.message || 'Unable to check for updates.',
    };
  }
}

function startLocalServer() {
  if (serverStarted) return;
  serverStarted = true;
  process.env.NODE_ENV = 'production';
  process.env.PORT = String(LOCAL_PORT);
  process.env.HOST = '127.0.0.1';
  process.env.APP_STATIC_DIR = path.join(app.getAppPath(), 'dist');
  require(path.join(app.getAppPath(), 'dist', 'server.cjs'));
}

async function waitForLocalServer(timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${LOCAL_URL}/api/health`, { cache: 'no-store' });
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Local application server did not start in time.');
}

async function createWindow() {
  startLocalServer();
  await waitForLocalServer();

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 420,
    minHeight: 640,
    title: `MT EPS TOPIK v${app.getVersion()}`,
    backgroundColor: '#f8fafc',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  await mainWindow.loadURL(LOCAL_URL);
}

ipcMain.handle('eps:get-version', () => app.getVersion());
ipcMain.handle('eps:check-updates', () => checkForUpdates());
ipcMain.handle('eps:open-update', async (_event, url) => {
  if (!url || !/^https:\/\//i.test(String(url))) return false;
  await shell.openExternal(String(url));
  return true;
});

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

  app.whenReady().then(async () => {
    try {
      await createWindow();
      setTimeout(async () => {
        const update = await checkForUpdates();
        if (update.ok && update.available && update.windowsUrl && mainWindow) {
          const result = await dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: 'MT EPS TOPIK Update',
            message: `MT EPS TOPIK ${update.latest} is available.`,
            detail: Array.isArray(update.notes) ? update.notes.slice(0, 5).join('\n• ') : '',
            buttons: ['Later', 'Download Update'],
            defaultId: 1,
            cancelId: 0,
          });
          if (result.response === 1) await shell.openExternal(update.windowsUrl);
        }
      }, 5000);
    } catch (error) {
      dialog.showErrorBox('MT EPS TOPIK startup error', error?.message || String(error));
      app.quit();
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
