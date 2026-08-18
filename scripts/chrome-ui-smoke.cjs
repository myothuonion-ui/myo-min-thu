const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const WebSocket = require('ws');

const chromePath = process.env.MT_EPS_CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const outputDir = path.resolve(process.cwd(), 'artifacts', 'ui-smoke');
const profileDir = path.join(outputDir, 'chrome-profile');
const pageUrl = process.env.MT_EPS_PREVIEW_URL || pathToFileURL(path.resolve(process.cwd(), 'dist', 'index.html')).href;
const port = 9327;

fs.mkdirSync(outputDir, { recursive: true });
fs.mkdirSync(profileDir, { recursive: true });

const chrome = spawn(chromePath, [
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-networking',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profileDir}`,
  'about:blank',
], { windowsHide: true, stdio: 'ignore' });

async function waitForJson(url, timeoutMs = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url, { method: url.includes('/json/new?') ? 'PUT' : 'GET' });
      if (response.ok) return response.json();
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Chrome endpoint did not become ready: ${url}`);
}

function cdpClient(webSocketDebuggerUrl) {
  const socket = new WebSocket(webSocketDebuggerUrl);
  const pending = new Map();
  let id = 0;
  socket.on('message', (raw) => {
    const message = JSON.parse(String(raw));
    if (!message.id || !pending.has(message.id)) return;
    const item = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) item.reject(new Error(message.error.message));
    else item.resolve(message.result);
  });
  return new Promise((resolve, reject) => {
    socket.once('error', reject);
    socket.once('open', () => resolve({
      send(method, params = {}) {
        return new Promise((resolveRequest, rejectRequest) => {
          const requestId = ++id;
          pending.set(requestId, { resolve: resolveRequest, reject: rejectRequest });
          socket.send(JSON.stringify({ id: requestId, method, params }));
        });
      },
      close() { socket.close(); },
    }));
  });
}

async function evaluate(client, expression) {
  const result = await client.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Browser evaluation failed.');
  return result.result?.value;
}

async function waitForApp(client) {
  const started = Date.now();
  while (Date.now() - started < 15000) {
    if (await evaluate(client, `Boolean(document.querySelector('button[aria-label="Choose card type"]'))`)) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('MT EPS TOPIK did not render.');
}

async function capture(client, filename) {
  const result = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(path.join(outputDir, filename), Buffer.from(result.data, 'base64'));
}

const layoutExpression = `(() => {
  const layer = document.querySelector('[role="dialog"]');
  const dialog = layer?.firstElementChild || layer;
  const rect = dialog?.getBoundingClientRect();
  const clippedHorizontally = dialog ? Array.from(dialog.querySelectorAll('*')).some((element) => {
    const style = getComputedStyle(element);
    return element.scrollWidth > element.clientWidth + 1 && (style.overflowX === 'auto' || style.overflowX === 'scroll');
  }) : false;
  const mobileNav = document.querySelector('.premium-mobile-nav');
  return {
    title: document.title,
    viewport: { width: innerWidth, height: innerHeight },
    dialog: rect ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : null,
    dialogInsideViewport: !rect || (rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight),
    horizontalOverflow: document.body.scrollWidth > document.documentElement.clientWidth + 1,
    clippedHorizontally,
    mobileNavOverflow: Boolean(mobileNav && mobileNav.scrollWidth > mobileNav.clientWidth + 1),
    officialDataVisible: Array.from(document.querySelectorAll('button')).some((button) => button.textContent?.includes('Official Data')),
    generatorInputVisible: Array.from(document.querySelectorAll('button')).some((button) => button.textContent?.includes('Generator Input')),
    chapterVisible: Array.from(document.querySelectorAll('label')).some((label) => label.textContent?.includes('Chapter 1–60')),
  };
})()`;

async function runViewport(client, width, height, prefix) {
  await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 620 });
  await client.send('Page.navigate', { url: pageUrl });
  await waitForApp(client);
  await capture(client, `${prefix}-generator.png`);

  await evaluate(client, `document.querySelector('button[aria-label="Choose card type"]')?.click()`);
  await new Promise((resolve) => setTimeout(resolve, 200));
  const chooser = await evaluate(client, layoutExpression);
  await capture(client, `${prefix}-card-types.png`);

  await evaluate(client, `document.querySelector('button[aria-label="Close card type chooser"]')?.click(); window.dispatchEvent(new CustomEvent('topik:open-db-source'))`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  const database = await evaluate(client, layoutExpression);
  await capture(client, `${prefix}-db-source.png`);
  return { chooser, database };
}

(async () => {
  try {
    await waitForJson(`http://127.0.0.1:${port}/json/version`);
    const target = await waitForJson(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(pageUrl)}`);
    const client = await cdpClient(target.webSocketDebuggerUrl);
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    const desktop = await runViewport(client, 1180, 820, 'desktop');
    const mobile = await runViewport(client, 412, 915, 'mobile');
    const result = { pageUrl, desktop, mobile };
    fs.writeFileSync(path.join(outputDir, 'ui-smoke.json'), JSON.stringify(result, null, 2));
    const states = [desktop.chooser, desktop.database, mobile.chooser, mobile.database];
    const failed = states.some((state) => !state.dialogInsideViewport || state.horizontalOverflow || state.clippedHorizontally || state.mobileNavOverflow || state.title !== 'MT EPS TOPIK') ||
      !desktop.database.officialDataVisible || !desktop.database.generatorInputVisible || !desktop.database.chapterVisible ||
      !mobile.database.officialDataVisible || !mobile.database.generatorInputVisible || !mobile.database.chapterVisible;
    console.log(JSON.stringify(result, null, 2));
    client.close();
    chrome.kill();
    process.exitCode = failed ? 1 : 0;
  } catch (error) {
    console.error(error);
    chrome.kill();
    process.exitCode = 1;
  }
})();
