import express from 'express';
import cors from 'cors';
import path from 'path';
import { loadEnvFile } from 'node:process';
import {
  AI_PROVIDER_IDS,
  PROVIDER_META,
  sanitizeModelId,
  sanitizeProviderBaseUrl,
  sortLatestModels,
  type AiProviderId,
} from './supabase/functions/_shared/ai-providers';

const NVIDIA_API_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_NVIDIA_MODEL = 'google/gemma-4-31b-it';
const NVIDIA_MODEL_PATTERN = /^[A-Za-z0-9._/-]{3,128}$/;

// Local development convenience only. Supabase admin access is handled by hosted Edge Functions,
// so the desktop app never needs a Supabase secret key.
if (process.env.NODE_ENV !== 'production') {
  try {
    loadEnvFile('.env.local');
  } catch {
    // Optional local file. Provider keys can also be entered in the app UI.
  }
}

function resolveProviderBaseUrl(provider: AiProviderId, customBaseUrl?: unknown): string {
  if (provider === 'custom') {
    const clean = sanitizeProviderBaseUrl(customBaseUrl);
    if (!clean) throw new Error('Enter a valid https:// base URL for the custom provider.');
    return clean;
  }
  return PROVIDER_META[provider].baseUrl;
}

async function fetchLiveProviderModels(provider: AiProviderId, apiKey: string, customBaseUrl?: unknown) {
  const baseUrl = resolveProviderBaseUrl(provider, customBaseUrl);
  const cleanKey = apiKey.replace(/[^\x20-\x7E]/g, '').trim();

  if (provider === 'gemini') {
    if (!cleanKey) throw new Error('Enter your Gemini API key before checking latest Gemini models.');
    const response = await fetch(`${baseUrl}/models?pageSize=200`, {
      headers: { 'x-goog-api-key': cleanKey },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`Gemini model list failed: ${response.status} ${await response.text()}`);
    const payload: any = await response.json();
    const rawModels = Array.isArray(payload?.models)
      ? payload.models
          .filter((item: any) => !Array.isArray(item?.supportedGenerationMethods) || item.supportedGenerationMethods.includes('generateContent'))
          .map((item: any) => String(item?.name || '').replace(/^models\//, ''))
      : [];
    const models = sortLatestModels('gemini', rawModels);
    return { provider, baseUrl, models, latestModel: models[0] || PROVIDER_META.gemini.defaultModel };
  }

  if (provider === 'anthropic') {
    if (!cleanKey) throw new Error('Enter your Anthropic API key before checking latest Claude models.');
    const response = await fetch(`${baseUrl}/models?limit=100`, {
      headers: { 'x-api-key': cleanKey, 'anthropic-version': '2023-06-01' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`Anthropic model list failed: ${response.status} ${await response.text()}`);
    const payload: any = await response.json();
    const rawModels = Array.isArray(payload?.data) ? payload.data.map((item: any) => String(item?.id || '')) : [];
    const models = sortLatestModels('anthropic', rawModels);
    return { provider, baseUrl, models, latestModel: models[0] || PROVIDER_META.anthropic.defaultModel };
  }

  if (PROVIDER_META[provider].requiresKeyForModels && !cleanKey) {
    throw new Error(`Enter your ${PROVIDER_META[provider].label} API key before checking latest models.`);
  }
  const response = await fetch(`${baseUrl}/models`, {
    headers: cleanKey ? { Authorization: `Bearer ${cleanKey}` } : {},
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`${PROVIDER_META[provider].label} model list failed: ${response.status} ${await response.text()}`);
  const payload: any = await response.json();
  const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.models) ? payload.models : [];
  const rawModels = list.map((item: any) => String(item?.id || item?.name || ''));
  const models = sortLatestModels(provider, rawModels);
  return { provider, baseUrl, models, latestModel: models[0] || PROVIDER_META[provider].defaultModel };
}

async function runProviderChat(params: {
  provider: AiProviderId;
  apiKey: string;
  model: string;
  baseUrl?: unknown;
  prompt: string;
  systemPrompt?: string;
  jsonMode?: boolean;
}) {
  const { provider, prompt, systemPrompt, jsonMode } = params;
  const cleanKey = params.apiKey.replace(/[^\x20-\x7E]/g, '').trim();
  if (!cleanKey) throw new Error(`Missing ${PROVIDER_META[provider].label} API key.`);
  const model = sanitizeModelId(params.model, PROVIDER_META[provider].defaultModel);
  if (!model) throw new Error(`Select or enter a valid ${PROVIDER_META[provider].label} model ID.`);
  const baseUrl = resolveProviderBaseUrl(provider, params.baseUrl);

  if (provider === 'gemini') {
    const response = await fetch(`${baseUrl}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      signal: AbortSignal.timeout(45_000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cleanKey },
      body: JSON.stringify({
        ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: jsonMode ? 0.35 : 0.4,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });
    const payload: any = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.error?.message || `Gemini API failed (${response.status})`);
    }
    const text = (payload?.candidates?.[0]?.content?.parts || []).map((part: any) => part?.text || '').join('').trim();
    if (!text) throw new Error('Gemini returned an empty response.');
    return { provider, model, text, choices: [{ message: { content: text } }] };
  }

  if (provider === 'anthropic') {
    const response = await fetch(`${baseUrl}/messages`, {
      method: 'POST',
      signal: AbortSignal.timeout(45_000),
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cleanKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        ...(systemPrompt ? { system: systemPrompt } : {}),
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    const payload: any = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.error?.message || `Anthropic API failed (${response.status})`);
    }
    const text = (Array.isArray(payload?.content) ? payload.content : [])
      .filter((item: any) => item?.type === 'text')
      .map((item: any) => String(item?.text || ''))
      .join('')
      .trim();
    if (!text) throw new Error('Anthropic returned an empty response.');
    return { provider, model, text, choices: [{ message: { content: text } }] };
  }

  const messages: Array<{ role: string; content: string }> = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  messages.push({ role: 'user', content: prompt });
  const body: Record<string, unknown> = { model, messages };
  if (jsonMode && ['openai', 'deepseek', 'groq'].includes(provider)) {
    body.response_format = { type: 'json_object' };
  }
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    signal: AbortSignal.timeout(45_000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cleanKey}`,
    },
    body: JSON.stringify(body),
  });
  const payload: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error?.message || `${PROVIDER_META[provider].label} API failed (${response.status})`);
  }
  const text = String(payload?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error(`${PROVIDER_META[provider].label} returned an empty response.`);
  return { provider, model, text, choices: [{ message: { content: text } }] };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '127.0.0.1' : '0.0.0.0');

  app.use(cors());
  app.use(express.json({ limit: '50mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, runtime: process.env.NODE_ENV === 'production' ? 'desktop' : 'development' });
  });

  // Cloudflare Workers AI proxy. User-provided credentials stay local to the running app request.
  app.post('/api/generate-image', async (req, res) => {
    try {
      const { prompt, accountId, apiToken, imageBase64 } = req.body;
      const targetAccountId = accountId || process.env.CLOUDFLARE_ACCOUNT_ID;
      const targetApiToken = apiToken || process.env.CLOUDFLARE_API_TOKEN;

      if (!targetAccountId || !targetApiToken) {
        return res.status(400).json({ error: 'Missing Cloudflare Account ID or API Token' });
      }
      if (!prompt) return res.status(400).json({ error: 'Missing prompt' });

      const form = new FormData();
      form.append('prompt', prompt);
      form.append('width', '1024');
      form.append('height', '1024');

      if (imageBase64) {
        const buffer = Buffer.from(imageBase64, 'base64');
        const blob = new Blob([buffer], { type: 'image/png' });
        form.append('input_image_0', blob, 'image.png');
      }

      const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${targetAccountId}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${targetApiToken}` },
          body: form,
        },
      );

      if (!response.ok) {
        return res.status(response.status).json({ error: `Cloudflare API failed: ${await response.text()}` });
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const result: any = await response.json();
        if (result?.success && result?.result?.image) return res.json({ image: result.result.image });
        return res.status(500).json({ error: `Invalid JSON response from Cloudflare: ${JSON.stringify(result)}` });
      }

      const arrayBuffer = await response.arrayBuffer();
      return res.json({ image: Buffer.from(arrayBuffer).toString('base64') });
    } catch (error: any) {
      console.error('Cloudflare Error:', error);
      return res.status(500).json({ error: error?.message || 'Internal Server Error' });
    }
  });

  // NVIDIA proxy. The hosted base URL is fixed; the key and selected model come from shared local Settings.
  app.post('/api/nvidia-models', async (req, res) => {
    try {
      const apiKey = String(req.body?.apiKey || process.env.VITE_GLM_API_KEY || '').trim();
      const response = await fetch(`${NVIDIA_API_BASE_URL}/models`, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      });
      if (!response.ok) return res.status(response.status).json({ error: `NVIDIA model list failed: ${response.status} ${await response.text()}` });
      const payload: any = await response.json();
      const models = Array.isArray(payload?.data)
        ? payload.data.map((item: any) => String(item?.id || '')).filter((id: string) => NVIDIA_MODEL_PATTERN.test(id)).sort()
        : [];
      return res.json({ baseUrl: NVIDIA_API_BASE_URL, models });
    } catch (error: any) {
      return res.status(500).json({ error: error?.message || 'Unable to load NVIDIA models' });
    }
  });

  app.post('/api/glm-chat', async (req, res) => {
    try {
      const { apiKey, prompt } = req.body;
      const targetApiKey = apiKey || process.env.VITE_GLM_API_KEY;
      const model = String(req.body?.model || DEFAULT_NVIDIA_MODEL).trim();
      if (!targetApiKey) return res.status(400).json({ error: 'Missing Nvidia API Key' });
      if (!NVIDIA_MODEL_PATTERN.test(model)) return res.status(400).json({ error: 'Invalid NVIDIA model ID' });

      const response = await fetch(`${NVIDIA_API_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${targetApiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
        }),
      });

      if (!response.ok) {
        return res.status(response.status).json({ error: `Nvidia API Failed: ${response.status} ${await response.text()}` });
      }
      return res.json(await response.json());
    } catch (error: any) {
      console.error('Nvidia GLM Error:', error);
      return res.status(500).json({ error: error?.message || 'Internal Server Error' });
    }
  });

  app.post('/api/provider-models', async (req, res) => {
    try {
      const provider = String(req.body?.provider || '') as AiProviderId;
      if (!AI_PROVIDER_IDS.includes(provider)) {
        return res.status(400).json({ error: 'Unsupported AI provider.' });
      }
      const apiKey = String(req.body?.apiKey || '');
      const result = await fetchLiveProviderModels(provider, apiKey, req.body?.baseUrl);
      return res.json(result);
    } catch (error: any) {
      return res.status(400).json({ error: error?.message || 'Unable to check latest provider models.' });
    }
  });

  app.post('/api/provider-chat', async (req, res) => {
    try {
      const provider = String(req.body?.provider || '') as AiProviderId;
      if (!AI_PROVIDER_IDS.includes(provider)) {
        return res.status(400).json({ error: 'Unsupported AI provider.' });
      }
      const prompt = String(req.body?.prompt || '').trim();
      if (!prompt) return res.status(400).json({ error: 'Missing prompt.' });
      const result = await runProviderChat({
        provider,
        apiKey: String(req.body?.apiKey || ''),
        model: String(req.body?.model || ''),
        baseUrl: req.body?.baseUrl,
        prompt,
        systemPrompt: typeof req.body?.systemPrompt === 'string' ? req.body.systemPrompt : undefined,
        jsonMode: req.body?.jsonMode === true,
      });
      return res.json(result);
    } catch (error: any) {
      return res.status(400).json({ error: error?.message || 'Provider chat request failed.' });
    }
  });

  app.post('/api/telegram-direct', async (req, res) => {
    try {
      const botToken = String(req.body?.botToken || '').trim();
      const chatId = String(req.body?.chatId || '').trim();
      const mode = req.body?.mode === 'quiz' ? 'quiz' : 'photo';
      if (!/^\d{6,16}:[A-Za-z0-9_-]{20,}$/.test(botToken)) {
        return res.status(400).json({ error: 'Invalid Telegram Bot Token. Save your bot token in Settings → Telegram first.' });
      }
      if (!chatId) {
        return res.status(400).json({ error: 'Missing Telegram Channel / Chat ID. Save your destination in Settings → Telegram first.' });
      }

      const sendTelegramForm = async (method: string, form: FormData) => {
        const resp = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
          method: 'POST',
          body: form,
          signal: AbortSignal.timeout(45_000),
        });
        const data: any = await resp.json().catch(() => ({}));
        if (!resp.ok || data?.ok === false) {
          throw new Error(data?.description || `Telegram ${method} failed (${resp.status})`);
        }
        return data.result;
      };

      const sendTelegramJson = async (method: string, payload: Record<string, unknown>) => {
        const resp = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(30_000),
        });
        const data: any = await resp.json().catch(() => ({}));
        if (!resp.ok || data?.ok === false) {
          throw new Error(data?.description || `Telegram ${method} failed (${resp.status})`);
        }
        return data.result;
      };

      const caption = typeof req.body?.caption === 'string' ? req.body.caption.slice(0, 1000) : '';
      const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.replace(/^data:[^;]+;base64,/, '') : '';
      let messageId = '';

      if (audioBase64) {
        const audioForm = new FormData();
        audioForm.append('chat_id', chatId);
        if (caption) audioForm.append('caption', caption);
        const audioBuf = Buffer.from(audioBase64, 'base64');
        const filename = String(req.body?.audioFilename || 'eps-topik-listening.wav');
        audioForm.append('document', new Blob([audioBuf], { type: 'audio/wav' }), filename);
        const audioResult = await sendTelegramForm('sendDocument', audioForm);
        messageId = String(audioResult?.message_id || '');
      }

      if (mode === 'quiz') {
        const question = String(req.body?.questionText || '').trim().slice(0, 300);
        const passage = String(req.body?.passage || '').trim();
        const options = Array.isArray(req.body?.options)
          ? req.body.options.slice(0, 4).map((text: unknown) => ({ text: String(text || '').trim().slice(0, 100) }))
          : [];
        if (!question || options.length < 2) {
          return res.status(400).json({ error: 'Quiz poll requires a question and at least 2 options.' });
        }
        const correctOptionIndex = Math.max(0, Math.min(options.length - 1, Number(req.body?.correctOptionIndex) || 0));
        const description = `${caption}${passage ? `\n\n${passage}` : ''}`.trim().slice(0, 1024);
        const pollResult = await sendTelegramJson('sendPoll', {
          chat_id: chatId,
          question,
          ...(description ? { description } : {}),
          options,
          type: 'quiz',
          correct_option_ids: [correctOptionIndex],
          ...(typeof req.body?.explanation === 'string' && req.body.explanation.trim()
            ? { explanation: req.body.explanation.trim().slice(0, 200) }
            : {}),
          is_anonymous: true,
        });
        messageId = String(pollResult?.message_id || messageId);
        return res.json({ ok: true, messageId });
      }

      const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.replace(/^data:[^;]+;base64,/, '') : '';
      if (!imageBase64) {
        return res.status(400).json({ error: 'Missing imageBase64 for Main Template photo send.' });
      }
      const photoForm = new FormData();
      photoForm.append('chat_id', chatId);
      if (caption && !audioBase64) photoForm.append('caption', caption);
      const imageBuf = Buffer.from(imageBase64, 'base64');
      photoForm.append('photo', new Blob([imageBuf], { type: 'image/png' }), `eps-topik-${Date.now()}.png`);
      const photoResult = await sendTelegramForm('sendPhoto', photoForm);
      messageId = String(photoResult?.message_id || messageId);
      return res.json({ ok: true, messageId });
    } catch (error: any) {
      return res.status(400).json({ error: error?.message || 'Direct Telegram send failed.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    // Dynamic import keeps Vite out of the packaged production runtime.
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distPath = process.env.APP_STATIC_DIR || path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
  });
}

startServer();
