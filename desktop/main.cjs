const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');

const LOCAL_PORT = 38111;
const LOCAL_URL = `http://127.0.0.1:${LOCAL_PORT}`;
const UPDATE_MANIFEST_URL = 'https://raw.githubusercontent.com/myothuonion-ui/mt-eps-topik-releases/main/version.json';
const TRUSTED_RELEASE_PREFIX = 'https://github.com/myothuonion-ui/mt-eps-topik-releases/releases/download/';

let mainWindow = null;
let serverStarted = false;
let updateInProgress = false;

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

function isValidSha256(value) {
  return /^[a-f0-9]{64}$/i.test(String(value || '').trim());
}

function assertTrustedReleaseUrl(value) {
  const url = String(value || '');
  if (!url.startsWith(TRUSTED_RELEASE_PREFIX)) {
    throw new Error('Update asset URL is not from the trusted MT EPS TOPIK release repository.');
  }
  return url;
}

function sendUpdateProgress(payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('eps:update-progress', payload);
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
      platform: 'windows',
      current,
      latest,
      available: isNewerVersion(latest, current),
      notes: Array.isArray(manifest?.notes) ? manifest.notes : [],
      windowsUrl: manifest?.windowsUrl || null,
      windowsSha256: manifest?.windowsSha256 || null,
      publishedAt: manifest?.publishedAt || null,
      channel: manifest?.channel || 'stable',
    };
  } catch (error) {
    return {
      ok: false,
      platform: 'windows',
      current,
      latest: current,
      available: false,
      error: error?.message || 'Unable to check for updates.',
    };
  }
}

async function streamDownloadAndVerify(url, expectedSha256, destination) {
  if (!isValidSha256(expectedSha256)) throw new Error('Release SHA-256 is missing or invalid.');
  assertTrustedReleaseUrl(url);

  sendUpdateProgress({ stage: 'downloading', percent: 0, message: 'Downloading update…' });
  const response = await fetch(url, { redirect: 'follow', headers: { 'Cache-Control': 'no-cache' } });
  if (!response.ok || !response.body) throw new Error(`Update download failed (${response.status}).`);

  const total = Number(response.headers.get('content-length') || 0);
  const reader = response.body.getReader();
  const hash = crypto.createHash('sha256');
  const output = fs.createWriteStream(destination, { flags: 'w' });
  let downloaded = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      downloaded += chunk.length;
      hash.update(chunk);
      if (!output.write(chunk)) await new Promise((resolve) => output.once('drain', resolve));
      const percent = total > 0 ? Math.min(99, Math.floor((downloaded / total) * 100)) : null;
      sendUpdateProgress({ stage: 'downloading', percent, downloadedBytes: downloaded, totalBytes: total || null, message: percent === null ? 'Downloading update…' : `Downloading update… ${percent}%` });
    }
  } catch (error) {
    output.destroy();
    try { fs.unlinkSync(destination); } catch {}
    throw error;
  }

  await new Promise((resolve, reject) => {
    output.once('error', reject);
    output.end(resolve);
  });

  sendUpdateProgress({ stage: 'verifying', percent: 100, message: 'Verifying SHA-256…' });
  const actual = hash.digest('hex').toLowerCase();
  const expected = String(expectedSha256).trim().toLowerCase();
  if (actual !== expected) {
    try { fs.unlinkSync(destination); } catch {}
    throw new Error(`Update verification failed. Expected ${expected}, got ${actual}.`);
  }
  return actual;
}

function psQuote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function scheduleWindowsInstall(installerPath, latestVersion) {
  if (process.platform !== 'win32') throw new Error('Self-install is only available on Windows.');
  if (!app.isPackaged) throw new Error('Self-install is disabled in development mode.');

  const currentExe = process.execPath;
  const scriptPath = path.join(os.tmpdir(), `mt-eps-topik-update-${Date.now()}.ps1`);
  const currentPid = process.pid;
  const script = [
    '$ErrorActionPreference = "SilentlyContinue"',
    `$pidToWait = ${currentPid}`,
    `while (Get-Process -Id $pidToWait -ErrorAction SilentlyContinue) { Start-Sleep -Milliseconds 400 }`,
    `Start-Process -FilePath ${psQuote(installerPath)} -ArgumentList '/S' -Wait`,
    'Start-Sleep -Seconds 2',
    `if (Test-Path ${psQuote(currentExe)}) { Start-Process -FilePath ${psQuote(currentExe)} -ArgumentList '--updated-from=${latestVersion}' }`,
    `Remove-Item -LiteralPath ${psQuote(installerPath)} -Force -ErrorAction SilentlyContinue`,
    `Remove-Item -LiteralPath ${psQuote(scriptPath)} -Force -ErrorAction SilentlyContinue`,
  ].join('\r\n');
  fs.writeFileSync(scriptPath, script, 'utf8');

  const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath], {
    detached: true,
    windowsHide: true,
    stdio: 'ignore',
  });
  child.unref();
}

async function downloadAndInstallWindowsUpdate() {
  if (updateInProgress) return { ok: false, error: 'An update is already in progress.' };
  updateInProgress = true;
  try {
    const manifest = await fetchUpdateManifest();
    const current = app.getVersion();
    const latest = String(manifest?.windowsVersion || manifest?.version || current);
    if (!isNewerVersion(latest, current)) return { ok: true, available: false, current, latest };

    const url = assertTrustedReleaseUrl(manifest?.windowsUrl);
    const expectedSha = String(manifest?.windowsSha256 || '').trim().toLowerCase();
    if (!isValidSha256(expectedSha)) throw new Error('The release manifest does not contain a valid Windows SHA-256.');

    const destination = path.join(os.tmpdir(), `MT-EPS-TOPIK-Windows-v${latest}.exe`);
    try { fs.unlinkSync(destination); } catch {}
    const verifiedSha256 = await streamDownloadAndVerify(url, expectedSha, destination);

    sendUpdateProgress({ stage: 'installing', percent: 100, message: 'Verified. Installing and restarting…' });
    scheduleWindowsInstall(destination, latest);
    setTimeout(() => app.quit(), 450);
    return { ok: true, available: true, started: true, latest, verifiedSha256 };
  } catch (error) {
    sendUpdateProgress({ stage: 'error', percent: null, message: error?.message || 'Update failed.' });
    return { ok: false, error: error?.message || 'Update failed.' };
  } finally {
    updateInProgress = false;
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
ipcMain.handle('eps:install-update', () => downloadAndInstallWindowsUpdate());
ipcMain.handle('eps:open-update', async (_event, url) => {
  if (!url || !String(url).startsWith(TRUSTED_RELEASE_PREFIX)) return false;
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
        if (update.ok && update.available && update.windowsUrl && update.windowsSha256 && mainWindow) {
          const result = await dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: 'MT EPS TOPIK Update',
            message: `MT EPS TOPIK ${update.latest} is available.`,
            detail: Array.isArray(update.notes) ? update.notes.slice(0, 5).map((line) => `• ${line}`).join('\n') : '',
            buttons: ['Later', 'Update Now'],
            defaultId: 1,
            cancelId: 0,
          });
          if (result.response === 1) await downloadAndInstallWindowsUpdate();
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
