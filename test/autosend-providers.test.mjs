import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.Deno = {
  env: {
    get: (name) => ({ SUPABASE_URL: 'https://project.example', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test' })[name] || '',
  },
};

const { sortLatestModels, sanitizeProviderBaseUrl } = await import('../supabase/functions/_shared/ai-providers.ts');
const { chapterContext, normalizeScheduleInput, automationConfiguration } = await import('../supabase/functions/_shared/telegram-automation.ts');

test('sortLatestModels ranks latest chat models first and filters embedding/tts models', () => {
  const sorted = sortLatestModels('gemini', [
    'text-embedding-004',
    'gemini-2.5-flash',
    'gemini-3.8-flash-tts',
    'gemini-3.8-flash',
    'gemini-4-argon',
  ]);
  assert.ok(!sorted.includes('text-embedding-004'));
  assert.ok(!sorted.includes('gemini-3.8-flash-tts'));
  assert.equal(sorted[0], 'gemini-3.8-flash');
  assert.equal(sorted[1], 'gemini-4-argon');
});

test('sanitizeProviderBaseUrl allows HTTPS public endpoints and blocks localhost/private hosts', () => {
  assert.equal(sanitizeProviderBaseUrl('https://api.example.com/v1/'), 'https://api.example.com/v1');
  assert.equal(sanitizeProviderBaseUrl('http://api.example.com/v1'), '');
  assert.equal(sanitizeProviderBaseUrl('https://127.0.0.1/v1'), '');
  assert.equal(sanitizeProviderBaseUrl('https://192.168.1.10/v1'), '');
});

test('normalizeScheduleInput preserves Generator Input source flags and rejects empty sources', () => {
  const owner = { id: '12345678-1234-1234-1234-123456789abc', email: 'owner@example.com' };
  const base = {
    name: 'Generator Auto-Send',
    postTimes: ['20:00'],
    daysOfWeek: [1],
    chapterPlans: [{ chapter: 5, mode: 'fixed', counts: { vocab: 1, grammar: 0, blank: 0, reading: 0, listening: 0 } }],
  };
  const textbookOnly = normalizeScheduleInput({ ...base, includeTextbook: true, includeKnowledge: false }, owner);
  assert.equal(textbookOnly.include_textbook, true);
  assert.equal(textbookOnly.include_knowledge, false);
  assert.throws(() => normalizeScheduleInput({ ...base, includeTextbook: false, includeKnowledge: false }, owner), /Official textbook/);
});

test('chapterContext loads only selected Generator Input sources', async () => {
  const original = globalThis.fetch;
  const queriedTables = [];
  globalThis.fetch = async (url) => {
    const path = String(url).split('/rest/v1/')[1] || '';
    queriedTables.push(path);
    if (path.startsWith('chapters?')) return Response.json([{ chapter_number: 4, title_ko: '안녕하세요', title_mm: 'မင်္ဂလာပါ' }]);
    if (path.startsWith('chapter_textbook_pages?')) return Response.json([{ page_in_chapter: 1, section_type: 'dialogue', content_text: '안녕하세요?' }]);
    if (path.startsWith('chapter_knowledge_items?')) return Response.json([{ knowledge_type: 'vocabulary', label_ko: '인사', content_ko: '인사하다' }]);
    throw new Error(`Unexpected query: ${path}`);
  };
  try {
    const textbookOnly = await chapterContext(4, { includeTextbook: true, includeKnowledge: false });
    assert.ok(textbookOnly.source.includes('OFFICIAL TEXTBOOK'));
    assert.ok(!textbookOnly.source.includes('[Verified knowledge]'));
    assert.ok(!queriedTables.some((q) => q.startsWith('chapter_knowledge_items?')));

    queriedTables.length = 0;
    const knowledgeOnly = await chapterContext(4, { includeTextbook: false, includeKnowledge: true });
    assert.ok(knowledgeOnly.source.includes('[Verified knowledge]'));
    assert.ok(!knowledgeOnly.source.includes('OFFICIAL TEXTBOOK'));
    assert.ok(!queriedTables.some((q) => q.startsWith('chapter_textbook_pages?')));
  } finally {
    globalThis.fetch = original;
  }
});

test('single-provider automation configuration marks ready when only one provider key is configured', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('rpc/telegram_get_user_connection_secret')) {
      return Response.json(JSON.stringify({
        version: 4,
        telegramToken: '123456:abcdefghijklmnopqrstuvwxyz123456789',
        telegramChatId: '-1001234567890',
        geminiKey: '',
        nvidiaKey: 'nvapi-test-key-12345678901234567890',
        nvidiaModel: 'google/gemma-4-31b-it',
        activeProvider: 'nvidia',
        qaProvider: 'same',
        providers: {},
      }));
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  try {
    const config = await automationConfiguration('12345678-1234-1234-1234-123456789abc');
    assert.equal(config.telegram, true);
    assert.equal(config.nvidia, true);
    assert.equal(config.gemini, false);
    assert.equal(config.activeProvider, 'nvidia');
    assert.equal(config.ready, true);
  } finally {
    globalThis.fetch = original;
  }
});
