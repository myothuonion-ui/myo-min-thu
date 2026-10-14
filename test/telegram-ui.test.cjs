const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const rootPath = path.resolve(__dirname, '..');
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, IS_REACT_ACT_ENVIRONMENT: true });
const React = require('react');
const { act } = React;
const { createRoot } = require('react-dom/client');
fs.mkdirSync(path.join(rootPath, 'node_modules/.cache'), { recursive: true });
const cache = fs.mkdtempSync(path.join(rootPath, 'node_modules/.cache/telegram-ui-'));
const bundle = path.join(cache, 'panel.cjs');
require('esbuild').buildSync({ entryPoints: [path.join(rootPath, 'components/TelegramAutomationPanel.tsx')], outfile: bundle, bundle: true, platform: 'node', format: 'cjs', external: ['react'], logLevel: 'silent' });
const { TelegramAutomationPanel } = require(bundle);
localStorage.setItem('eps_telegram_bot_token','123456:abcdefghijklmnopqrstuvwxyz123456789');
localStorage.setItem('eps_content_bank_admin_session', JSON.stringify({ access_token: 'fake_test_token', refresh_token: 'fake_refresh', expires_at: Date.now() + 3600000 }));
const originalFetch = globalThis.fetch;
let saved;
globalThis.fetch = async (_url, init = {}) => {
  const body = init.body ? JSON.parse(init.body) : null;
  if (body?.action === 'save_schedule') { saved = body.schedule; return new Response(JSON.stringify({ schedule: { ...saved, id: 'test-schedule' } })); }
  return new Response(JSON.stringify({ configured: {telegram:true,gemini:true,nvidia:true,ready:true}, connection: null, schedules: saved ? [{ ...saved,id:'test-schedule' }] : [], recentRuns: [], queuedPosts: [] }));
};
const root = createRoot(document.getElementById('root'));
const labels = (text, scope = document) => [...scope.querySelectorAll('label')].filter((label) => label.textContent.trim().startsWith(text));
const input = (text, scope) => labels(text, scope)[0].querySelector('input');
const button = (text) => [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === text);
const edit = async (element, value) => {
  await act(async () => { element.focus(); });
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(element, value);
    element.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
};
const blur = async (element) => act(async () => element.blur());
const click = async (text) => act(async () => button(text).click());
after(async () => { await act(async () => root.unmount()); globalThis.fetch = originalFetch; dom.window.close(); fs.rmSync(cache,{ recursive:true,force:true }); });

test('numeric fields stay empty while editing and accept 60 without a leading zero', async () => {
  await act(async () => root.render(React.createElement(TelegramAutomationPanel)));
  const zero = input('Listening');
  assert.equal(zero.value, '0');
  await edit(zero, '');
  assert.equal(zero.value, '');
  await edit(zero, '60');
  await blur(zero);
  assert.equal(zero.value, '60');
  await edit(zero, '0'); await blur(zero);
});

test('adding a range keeps earlier chapters and applying the template changes every selected chapter', async () => {
  await edit(input('From chapter'), '2');
  await edit(input('To chapter'), '3');
  await click('Use range');
  assert.ok(document.body.textContent.includes('3 selected'));
  // The first occurrence belongs to the bulk question template.
  for (const type of ['Vocabulary','Grammar','Blank Q','Reading Q','Listening']) {
    const field = input(type); await edit(field, type === 'Vocabulary' ? '1' : '0'); await blur(field);
  }
  await click('Apply template to all selected chapters');
  assert.ok(document.body.textContent.includes('3 Q selected'));
});

test('60 chapters with a customized first chapter can exceed 60 questions', async () => {
  await click('Select all 1–60');
  const firstChapter = [...document.querySelectorAll('details')].find((details) => details.querySelector('summary')?.textContent.trim().startsWith('Chapter 1'));
  const vocab = input('Vocabulary', firstChapter);
  await edit(vocab,'5'); await blur(vocab);
  assert.ok(document.body.textContent.includes('64 Q selected'));
});

test('saving keeps unlimited posts, multiple daily starts, design choice and per-chapter counts', async () => {
  await click('Add another time');
  await click('Save schedule');
  assert.equal(saved.maxPostsPerRun,null);
  assert.deepEqual(saved.postTimes,['20:00','21:00']);
  assert.equal(saved.outputMode,'auto');
  assert.equal(saved.chapterPlans.length,60);
  assert.equal(saved.chapterPlans[0].counts.vocab,5);
  assert.equal(saved.chapterPlans.reduce((sum,plan)=>sum+Object.values(plan.counts).reduce((a,b)=>a+b,0),0),64);
});

