const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const targetStr = `  if (process.env.NODE_ENV !== 'production') {`;

const proxyCode = `  // API endpoint for Nvidia GLM API (CORS bypass)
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
              "Authorization": \`Bearer \${targetApiKey}\`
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

`;

code = code.replace(targetStr, proxyCode + targetStr);
fs.writeFileSync('server.ts', code);
console.log('Added /api/glm-chat proxy to server.ts');

let serviceCode = fs.readFileSync('services/geminiService.ts', 'utf8');
const oldGlmFunction = `async function callGlmBrain(glmApiKey: string, brainPrompt: string): Promise<string> {
    const cleanKey = sanitizeKey(glmApiKey);
    if (!cleanKey) {
        throw new Error("Nvidia API key is missing");
    }

    const endpoint = "https://integrate.api.nvidia.com/v1/chat/completions";
    const res = await fetch(endpoint, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": \`Bearer \${cleanKey}\`
        },
        body: JSON.stringify({
            model: "z-ai/glm-5.2",
            messages: [{ role: "user", content: brainPrompt }]
        })
    });

    if (!res.ok) {
        const txt = await res.text();
        throw new Error("Nvidia API Failed: " + res.status + " " + txt);
    }
    const data = await res.json();
    return data.choices[0].message.content;
}`;

const newGlmFunction = `async function callGlmBrain(glmApiKey: string, brainPrompt: string): Promise<string> {
    const cleanKey = sanitizeKey(glmApiKey);
    if (!cleanKey) {
        throw new Error("Nvidia API key is missing");
    }

    const res = await fetch("/api/glm-chat", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            apiKey: cleanKey,
            prompt: brainPrompt
        })
    });

    if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Nvidia API Proxy Failed");
    }
    const data = await res.json();
    if (!data.choices || !data.choices[0]) {
        throw new Error("Invalid response format from Nvidia proxy");
    }
    return data.choices[0].message.content;
}`;

serviceCode = serviceCode.replace(oldGlmFunction, newGlmFunction);
fs.writeFileSync('services/geminiService.ts', serviceCode);
console.log('Updated callGlmBrain to use proxy');
