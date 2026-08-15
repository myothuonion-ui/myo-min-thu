const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const targetFuncOld = `app.post('/api/generate-image', async (req, res) => {
    try {
      const { prompt, accountId, apiToken } = req.body;
      
      const targetAccountId = accountId || process.env.CLOUDFLARE_ACCOUNT_ID;
      const targetApiToken = apiToken || process.env.CLOUDFLARE_API_TOKEN;

      if (!targetAccountId || !targetApiToken) {
        return res.status(400).json({ error: 'Missing Cloudflare Account ID or API Token' });
      }

      if (!prompt) {
        return res.status(400).json({ error: 'Missing prompt' });
      }

      const response = await fetch(\`https://api.cloudflare.com/client/v4/accounts/\${targetAccountId}/ai/run/@cf/black-forest-labs/flux-1-schnell\`, {
        method: 'POST',
        headers: {
          'Authorization': \`Bearer \${targetApiToken}\`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ prompt })
      });`;

const targetFuncNew = `app.post('/api/generate-image', async (req, res) => {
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

      const response = await fetch(\`https://api.cloudflare.com/client/v4/accounts/\${targetAccountId}/ai/run/@cf/black-forest-labs/flux-2-klein-4b\`, {
        method: 'POST',
        headers: {
          'Authorization': \`Bearer \${targetApiToken}\`
          // Do not set Content-Type, let fetch generate the boundary
        },
        body: form
      });`;

code = code.replace(targetFuncOld, targetFuncNew);
fs.writeFileSync('server.ts', code);
console.log('Fixed server.ts');
