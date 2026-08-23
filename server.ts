import express from 'express';
import cors from 'cors';
import path from 'path';
import { loadEnvFile } from 'node:process';

const NVIDIA_API_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_NVIDIA_MODEL = 'nvidia/nemotron-3-super-120b-a12b';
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
