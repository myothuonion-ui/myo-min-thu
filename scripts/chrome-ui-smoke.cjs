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
    if (await evaluate(client, `Boolean(document.querySelector('#card-type-select'))`)) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('MT EPS TOPIK did not render.');
}

async function capture(client, filename) {
  const result = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(path.join(outputDir, filename), Buffer.from(result.data, 'base64'));
}

const layoutExpression = `(() => {
  const workspace = document.querySelector('main > section:not([hidden]) .studio-workspace-panel') || document.querySelector('main > section:not([hidden])');
  const rect = workspace?.getBoundingClientRect();
  const clippedHorizontally = workspace ? Array.from(workspace.querySelectorAll('*')).some((element) => {
    const style = getComputedStyle(element);
    return element.scrollWidth > element.clientWidth + 1 && (style.overflowX === 'auto' || style.overflowX === 'scroll');
  }) : false;
  const mobileNav = document.querySelector('.premium-bottom-nav');
  return {
    title: document.title,
    viewport: { width: innerWidth, height: innerHeight },
    workspace: rect ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : null,
    workspaceInsideWidth: !rect || (rect.left >= 0 && rect.right <= innerWidth),
    horizontalOverflow: document.body.scrollWidth > document.documentElement.clientWidth + 1,
    clippedHorizontally,
    mobileNavOverflow: Boolean(mobileNav && mobileNav.scrollWidth > mobileNav.clientWidth + 1),
    officialBrowseVisible: document.body.textContent?.includes('Official question list') || false,
    generatorInputVisible: document.body.textContent?.includes('Generator Input') || false,
    chapterVisible: Array.from(document.querySelectorAll('label')).some((label) => label.textContent?.includes('Chapter 1–60')),
    navLabels: Array.from(document.querySelectorAll('.ink-nav-item')).map((button) => button.textContent?.trim()),
  };
})()`;

async function runViewport(client, width, height, prefix) {
  await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 620 });
  await client.send('Page.navigate', { url: pageUrl });
  await waitForApp(client);
  await capture(client, `${prefix}-generator.png`);

  await evaluate(client, `window.dispatchEvent(new CustomEvent('topik:load-generator-content', { detail: { type: 'vocab', korean_word: '안전', pronunciation: '[안전]', meaning_mm: 'ဘေးကင်းမှု', example_kr: '안전을 확인하세요.', example_mm: 'ဘေးကင်းမှုကို စစ်ဆေးပါ။', tip: '안전 수칙을 지키세요.' } }))`);
  await new Promise((resolve) => setTimeout(resolve, 600));
  const editor = await evaluate(client, layoutExpression);
  await capture(client, `${prefix}-editor.png`);
  await evaluate(client, `Array.from(document.querySelectorAll('button')).find((button) => button.textContent?.includes('Render Final Card'))?.click()`);
  await new Promise((resolve) => setTimeout(resolve, 600));
  const final = await evaluate(client, `({ ...(${layoutExpression}), finalControls: ['Content quality', 'Save to database', 'Export Image', 'Edit Card', 'Clear'].every((label) => document.body.textContent?.includes(label)) })`);
  await capture(client, `${prefix}-final-review.png`);

  await evaluate(client, `Array.from(document.querySelectorAll('.ink-nav-item')).find((button) => button.textContent?.includes('Library'))?.click()`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  const library = await evaluate(client, layoutExpression);
  await capture(client, `${prefix}-library.png`);

  await evaluate(client, `Array.from(document.querySelectorAll('.ink-nav-item')).find((button) => button.textContent?.includes('Knowledge'))?.click()`);
  await new Promise((resolve) => setTimeout(resolve, 200));
  const knowledge = await evaluate(client, layoutExpression);
  await capture(client, `${prefix}-knowledge.png`);
  await evaluate(client, `Array.from(document.querySelectorAll('.ink-nav-item')).find((button) => button.textContent?.includes('Settings'))?.click()`);
  await new Promise((resolve) => setTimeout(resolve, 200));
  await evaluate(client, `Array.from(document.querySelectorAll('button')).find((button) => button.textContent?.includes('API Keys'))?.click()`);
  await new Promise((resolve) => setTimeout(resolve, 200));
  const settings = await evaluate(client, `({ ...(${layoutExpression}), modelControls: Boolean(document.querySelector('optgroup[label="Recommended Models"]')) && Boolean(document.querySelector('option[value="z-ai/glm-5.2"]')) && Array.from(document.querySelectorAll('button')).some((button) => button.textContent?.includes('Test Model')) && document.body.textContent?.includes('Advanced NVIDIA services') })`);
  await capture(client, `${prefix}-settings-models.png`);
  return { editor, final, library, knowledge, settings };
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
    const states = [desktop.editor, desktop.final, desktop.library, desktop.knowledge, desktop.settings, mobile.editor, mobile.final, mobile.library, mobile.knowledge, mobile.settings];
    const expectedNav = ['Library', 'Listen', 'Create', 'Knowledge', 'Settings'];
    const failed = states.some((state) => !state.workspaceInsideWidth || state.horizontalOverflow || state.clippedHorizontally || state.mobileNavOverflow || state.title !== 'MT EPS TOPIK' || JSON.stringify(state.navLabels) !== JSON.stringify(expectedNav)) ||
      desktop.library.officialBrowseVisible || !desktop.library.generatorInputVisible || !desktop.library.chapterVisible ||
      mobile.library.officialBrowseVisible || !mobile.library.generatorInputVisible || !mobile.library.chapterVisible ||
      !desktop.final.finalControls || !mobile.final.finalControls || !desktop.settings.modelControls || !mobile.settings.modelControls;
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
