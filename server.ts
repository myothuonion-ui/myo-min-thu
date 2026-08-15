import express from 'express';
import cors from 'cors';
import path from 'path';
import { createServer as createViteServer } from 'vite';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json({ limit: '50mb' }));

  // API endpoint for Cloudflare Image Generation
  app.post('/api/generate-image', async (req, res) => {
    try {
      const { prompt, accountId, apiToken, imageBase64 } = req.body;
      
      const targetAccountId = accountId || process.env.CLOUDFLARE_ACCOUNT_ID;
      const targetApiToken = apiToken || process.env.CLOUDFLARE_API_TOKEN;

      if (!targetAccountId || !targetApiToken) {
        return res.status(400).json({ error: 'Missing Cloudflare Account ID or API Token' });
      }

      if (!prompt) {
        return res.status(400).json({ error: 'Missing prompt' });
      }

      const form = new FormData();
      form.append("prompt", prompt);
      form.append("width", "1024");
      form.append("height", "1024");
      
      // If we are given an image (e.g. Image Remaster), pass it to input_image_0
      if (imageBase64) {
          // Convert base64 to Blob
          const buffer = Buffer.from(imageBase64, 'base64');
          const blob = new Blob([buffer], { type: 'image/png' });
          form.append("input_image_0", blob, "image.png");
      }

      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${targetAccountId}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${targetApiToken}`
          // Do not set Content-Type, let fetch generate the boundary
        },
        body: form
      });

      if (!response.ok) {
        const errorText = await response.text();
        return res.status(response.status).json({ error: `Cloudflare API failed: ${errorText}` });
      }

      const contentType = response.headers.get('content-type') || '';
      
      if (contentType.includes('application/json')) {
          const result = await response.json();
          if (result.success && result.result && result.result.image) {
              return res.json({ image: result.result.image });
          }
          return res.status(500).json({ error: 'Invalid JSON response from CF: ' + JSON.stringify(result) });
      } else {
          // It's likely a binary image buffer
          const arrayBuffer = await response.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const base64Image = buffer.toString('base64');
          return res.json({ image: base64Image });
      }
    } catch (e: any) {
      console.error('Cloudflare Error:', e);
      res.status(500).json({ error: e.message || 'Internal Server Error' });
    }
  });

  // API endpoint for Nvidia GLM API (CORS bypass)
  app.post('/api/glm-chat', async (req, res) => {
    try {
      const { apiKey, prompt } = req.body;
      const targetApiKey = apiKey || process.env.VITE_GLM_API_KEY;

      if (!targetApiKey) {
        return res.status(400).json({ error: 'Missing Nvidia API Key' });
      }

      const endpoint = "https://integrate.api.nvidia.com/v1/chat/completions";
      const response = await fetch(endpoint, {
          method: "POST",
          headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${targetApiKey}`
          },
          body: JSON.stringify({
              model: "z-ai/glm-5.2",
              messages: [{ role: "user", content: prompt }]
          })
      });

      if (!response.ok) {
          const txt = await response.text();
          return res.status(response.status).json({ error: "Nvidia API Failed: " + response.status + " " + txt });
      }
      
      const data = await response.json();
      res.json(data);
    } catch (e: any) {
      console.error('Nvidia GLM Error:', e);
      res.status(500).json({ error: e.message || 'Internal Server Error' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
