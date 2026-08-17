const { app, BrowserWindow, ipcMain, safeStorage, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const secretsFile = () => path.join(app.getPath('userData'), 'secure-store.json');
const startupLogFile = () => path.join(app.getPath('userData'), 'startup.log');
const smokeArgument = process.argv.find((argument) => argument.startsWith('--mt-smoke-report='));
const smokeReportFile = smokeArgument
  ? path.resolve(smokeArgument.slice('--mt-smoke-report='.length))
  : null;

function readStore() {
  try {
    return JSON.parse(fs.readFileSync(secretsFile(), 'utf8'));
  } catch {
    return {};
  }
}

function writeStore(store) {
  fs.mkdirSync(path.dirname(secretsFile()), { recursive: true });
  fs.writeFileSync(secretsFile(), JSON.stringify(store), { mode: 0o600 });
}

function writeStartupLog(message) {
  try {
    fs.mkdirSync(path.dirname(startupLogFile()), { recursive: true });
    fs.appendFileSync(startupLogFile(), `[${new Date().toISOString()}] ${message}\n`);
  } catch {
    // A diagnostic log must never prevent the app from starting.
  }
}

function finishSmokeTest(result, exitCode) {
  if (!smokeReportFile) return;
  try {
    fs.mkdirSync(path.dirname(smokeReportFile), { recursive: true });
    fs.writeFileSync(smokeReportFile, JSON.stringify(result, null, 2));
  } catch (error) {
    writeStartupLog(`Unable to write smoke report: ${error.stack || error}`);
    app.exit(1);
    return;
  }
  app.exit(exitCode);
}

function startupErrorHtml(message) {
  const escaped = String(message)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  return `<!doctype html><meta charset="utf-8"><title>MT EPS TOPIK startup error</title>
    <body style="font-family:Segoe UI,sans-serif;background:#f8fafc;color:#0f172a;padding:40px">
      <h1 style="font-size:24px">MT EPS TOPIK could not start</h1>
      <p>${escaped}</p>
      <p>Diagnostic log: ${startupLogFile()}</p>
    </body>`;
}

ipcMain.handle('mt:secure-set', async (_event, key, value) => {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows secure storage is unavailable.');
  const store = readStore();
  store[key] = safeStorage.encryptString(String(value)).toString('base64');
  writeStore(store);
  return true;
});

ipcMain.handle('mt:secure-get', async (_event, key) => {
  const store = readStore();
  if (!store[key] || !safeStorage.isEncryptionAvailable()) return null;
  return safeStorage.decryptString(Buffer.from(store[key], 'base64'));
});

ipcMain.handle('mt:secure-remove', async (_event, key) => {
  const store = readStore();
  delete store[key];
  writeStore(store);
  return true;
});

ipcMain.handle('mt:open-external', async (_event, url) => {
  if (typeof url !== 'string' || !/^https:\/\//i.test(url)) {
    throw new Error('Only HTTPS update links are allowed.');
  }
  await shell.openExternal(url);
  return true;
});

ipcMain.handle('mt:glm-chat', async (_event, { apiKey, prompt }) => {
  const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: 'z-ai/glm-5.2', messages: [{ role: 'user', content: prompt }] })
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`NVIDIA API failed (${response.status}): ${text}`);
  return JSON.parse(text);
});

ipcMain.handle('mt:generate-image', async (_event, { prompt, accountId, apiToken, imageBase64 }) => {
  const form = new FormData();
  form.append('prompt', prompt);
  form.append('width', '1024');
  form.append('height', '1024');
  if (imageBase64) {
    const blob = new Blob([Buffer.from(imageBase64, 'base64')], { type: 'image/png' });
    form.append('input_image_0', blob, 'image.png');
  }
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`,
    { method: 'POST', headers: { Authorization: `Bearer ${apiToken}` }, body: form }
  );
  if (!response.ok) throw new Error(`Cloudflare API failed (${response.status}): ${await response.text()}`);
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = await response.json();
    if (json?.result?.image) return { image: json.result.image };
    throw new Error('Cloudflare returned an unexpected JSON response.');
  }
  return { image: Buffer.from(await response.arrayBuffer()).toString('base64') };
});

function createWindow() {
  const appRoot = app.getAppPath();
  const rendererFile = path.join(appRoot, 'dist', 'index.html');
  const preloadFile = path.join(appRoot, 'electron', 'preload.cjs');
  const win = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 900,
    minHeight: 700,
    title: 'MT EPS TOPIK',
    show: !smokeReportFile,
    backgroundColor: '#f8fafc',
    webPreferences: {
      preload: preloadFile,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });
  let startupSettled = false;

  const failStartup = async (error) => {
    if (startupSettled) return;
    startupSettled = true;
    const message = error instanceof Error ? error.stack || error.message : String(error);
    writeStartupLog(`Startup failed. appRoot=${appRoot} renderer=${rendererFile} preload=${preloadFile} error=${message}`);
    if (smokeReportFile) {
      finishSmokeTest({ ok: false, error: message, appRoot, rendererFile, preloadFile }, 1);
      return;
    }
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(startupErrorHtml(message))}`);
  };

  win.removeMenu();
  win.webContents.on('did-fail-load', (_event, code, description, validatedUrl, isMainFrame) => {
    if (isMainFrame === false) return;
    void failStartup(new Error(`Renderer load failed (${code}) ${description}: ${validatedUrl}`));
  });
  win.webContents.on('preload-error', (_event, preloadPath, error) => {
    void failStartup(new Error(`Preload failed at ${preloadPath}: ${error.stack || error}`));
  });
  win.webContents.on('render-process-gone', (_event, details) => {
    void failStartup(new Error(`Renderer process exited: ${JSON.stringify(details)}`));
  });

  const onConsoleMessage = (_event, detailsOrLevel, oldMessage, oldLine, oldSourceId) => {
    if (startupSettled) return;
    const details = typeof detailsOrLevel === 'object'
      ? detailsOrLevel
      : { level: detailsOrLevel, message: oldMessage, lineNumber: oldLine, sourceId: oldSourceId };
    const severeLevels = new Set([2, 3, 'warning', 'error']);
    if (severeLevels.has(details.level) || Number(details.level) >= 2) {
      writeStartupLog(`Renderer console: ${details.message} (${details.sourceId || 'unknown'}:${details.lineNumber || 0})`);
    }
  };
  win.webContents.on('console-message', onConsoleMessage);

  win.webContents.once('did-finish-load', () => {
    setTimeout(async () => {
      if (startupSettled) return;
      try {
        const state = await win.webContents.executeJavaScript(`(() => {
          const root = document.getElementById('root');
          return {
            url: location.href,
            title: document.title,
            rootChildren: root ? root.childElementCount : 0,
            textSample: root ? root.innerText.trim().slice(0, 200) : ''
          };
        })()`, true);
        if (!state.rootChildren || !state.textSample) {
          throw new Error(`Renderer finished loading but the UI root is empty: ${JSON.stringify(state)}`);
        }
        startupSettled = true;
        win.webContents.removeListener('console-message', onConsoleMessage);
        writeStartupLog(`Startup succeeded. renderer=${rendererFile} url=${state.url}`);
        finishSmokeTest({ ok: true, appRoot, rendererFile, preloadFile, ...state }, 0);
      } catch (error) {
        await failStartup(error);
      }
    }, 2500);
  });

  if (!fs.existsSync(rendererFile)) {
    void failStartup(new Error(`Packaged renderer is missing: ${rendererFile}`));
    return;
  }
  if (!fs.existsSync(preloadFile)) {
    void failStartup(new Error(`Packaged preload is missing: ${preloadFile}`));
    return;
  }

  win.loadFile(rendererFile).catch(failStartup);
}

process.on('uncaughtException', (error) => {
  writeStartupLog(`Main process uncaught exception: ${error.stack || error}`);
  if (smokeReportFile) finishSmokeTest({ ok: false, error: error.stack || String(error) }, 1);
  else app.exit(1);
});
process.on('unhandledRejection', (error) => {
  writeStartupLog(`Main process unhandled rejection: ${error?.stack || error}`);
  if (smokeReportFile) finishSmokeTest({ ok: false, error: error?.stack || String(error) }, 1);
  else app.exit(1);
});

app.whenReady().then(() => {
  writeStartupLog(`Starting MT EPS TOPIK ${app.getVersion()} packaged=${app.isPackaged}`);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

