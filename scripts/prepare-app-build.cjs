const fs = require('fs');

function replaceBetween(text, startMarker, endMarker, replacement) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker, start);
  if (start < 0 || end < 0) throw new Error(`Patch markers not found: ${startMarker}`);
  return text.slice(0, start) + replacement + text.slice(end);
}

// Make Vite assets work from Electron file:// and Capacitor bundled web assets.
let vite = fs.readFileSync('vite.config.ts', 'utf8');
if (!vite.includes("base: './'")) vite = vite.replace('return {\n      server:', "return {\n      base: './',\n      server:");
fs.writeFileSync('vite.config.ts', vite);

let html = fs.readFileSync('index.html', 'utf8');
html = html.replace('<title>TOPIK Flashcard Generator</title>', '<title>MT EPS TOPIK</title>');
fs.writeFileSync('index.html', html);

// Wire the existing API-key settings screen to platform-aware storage.
let appTsx = fs.readFileSync('App.tsx', 'utf8');
if (!appTsx.includes("from './services/keyStore'")) {
  appTsx = appTsx.replace(
    "import { generateFlashcardContent, LogEntry } from './services/geminiService';",
    "import { generateFlashcardContent, LogEntry } from './services/geminiService';\nimport { loadApiKeys, saveApiKeys } from './services/keyStore';"
  );
}

const initKeysBlock = `  // --- INIT: Load API Keys ---\n  useEffect(() => {\n    let active = true;\n    (async () => {\n      const keys = await loadApiKeys();\n      if (!active) return;\n      setCustomApiKey(keys.gemini);\n      setGlmApiKey(keys.glm);\n      setCfAccountId(keys.cfAccountId);\n      setCfApiToken(keys.cfToken);\n    })();\n    return () => { active = false; };\n  }, []);\n\n`;
appTsx = replaceBetween(appTsx, '  // --- INIT: Load API Key ---', '  // --- EFFECT: Clear File on Mode Change ---', initKeysBlock);

const saveKeysBlock = `  // Save to storage on button click\n  const saveApiKeyToStorage = async () => {\n      const trimmed = customApiKey.trim();\n      const trimmedGlm = glmApiKey.trim();\n      const trimmedCfAcc = cfAccountId.trim();\n      const trimmedCfTok = cfApiToken.trim();\n      setCustomApiKey(trimmed);\n      setGlmApiKey(trimmedGlm);\n      setCfAccountId(trimmedCfAcc);\n      setCfApiToken(trimmedCfTok);\n      await saveApiKeys({\n        gemini: trimmed,\n        glm: trimmedGlm,\n        cfAccountId: trimmedCfAcc,\n        cfToken: trimmedCfTok\n      });\n      alert(\"API Keys Saved Successfully!\");\n  };\n  \n`;
appTsx = replaceBetween(appTsx, '  // Save to storage on button click', '  // --- GLOBAL WATERMARK HANDLERS ---', saveKeysBlock);
fs.writeFileSync('App.tsx', appTsx);

// Route provider calls natively on Android and through Electron IPC on Windows.
let svc = fs.readFileSync('services/geminiService.ts', 'utf8');
if (!svc.includes("from '@capacitor/core'")) {
  svc = svc.replace("import { GoogleGenAI } from '@google/genai';", "import { GoogleGenAI } from '@google/genai';\nimport { Capacitor } from '@capacitor/core';");
}

const glmFn = `async function callGlmBrain(glmApiKey: string, brainPrompt: string): Promise<string> {\n    const cleanKey = sanitizeKey(glmApiKey);\n    if (!cleanKey) throw new Error(\"Nvidia API key is missing\");\n    let data: any;\n    if (typeof window !== 'undefined' && window.mtDesktop) {\n        data = await window.mtDesktop.glmChat({ apiKey: cleanKey, prompt: brainPrompt });\n    } else if (Capacitor.isNativePlatform()) {\n        const res = await fetch(\"https://integrate.api.nvidia.com/v1/chat/completions\", {\n            method: \"POST\",\n            headers: { \"Content-Type\": \"application/json\", \"Authorization\": \`Bearer \${cleanKey}\` },\n            body: JSON.stringify({ model: \"z-ai/glm-5.2\", messages: [{ role: \"user\", content: brainPrompt }] })\n        });\n        if (!res.ok) throw new Error(\"Nvidia API Failed: \" + res.status + \" \" + await res.text());\n        data = await res.json();\n    } else {\n        const res = await fetch(\"/api/glm-chat\", {\n            method: \"POST\", headers: { \"Content-Type\": \"application/json\" },\n            body: JSON.stringify({ apiKey: cleanKey, prompt: brainPrompt })\n        });\n        if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || \"Nvidia API Proxy Failed\"); }\n        data = await res.json();\n    }\n    if (!data.choices || !data.choices[0]) throw new Error(\"Invalid response format from Nvidia\");\n    return data.choices[0].message.content;\n}\n\n`;
svc = replaceBetween(svc, 'async function callGlmBrain', 'async function generateCloudflareImage', glmFn);

const cfFn = `async function generateCloudflareImage(prompt: string, accountId: string, apiToken: string, imageBase64?: string): Promise<string> {\n    const cleanAcc = sanitizeKey(accountId);\n    const cleanTok = sanitizeKey(apiToken);\n    const payload: any = { prompt, accountId: cleanAcc, apiToken: cleanTok };\n    if (imageBase64) payload.imageBase64 = imageBase64;\n    if (typeof window !== 'undefined' && window.mtDesktop) {\n        const data = await window.mtDesktop.generateImage(payload);\n        return data.image;\n    }\n    if (Capacitor.isNativePlatform()) {\n        const form = new FormData();\n        form.append(\"prompt\", prompt); form.append(\"width\", \"1024\"); form.append(\"height\", \"1024\");\n        if (imageBase64) {\n            const bytes = Uint8Array.from(atob(imageBase64), c => c.charCodeAt(0));\n            form.append(\"input_image_0\", new Blob([bytes], { type: \"image/png\" }), \"image.png\");\n        }\n        const response = await fetch(\`https://api.cloudflare.com/client/v4/accounts/\${cleanAcc}/ai/run/@cf/black-forest-labs/flux-2-klein-4b\`, {\n            method: 'POST', headers: { 'Authorization': \`Bearer \${cleanTok}\` }, body: form\n        });\n        if (!response.ok) throw new Error(\`Cloudflare API failed: \${response.status} \${await response.text()}\`);\n        const contentType = response.headers.get('content-type') || '';\n        if (contentType.includes('application/json')) { const result: any = await response.json(); if (result?.result?.image) return result.result.image; throw new Error('Invalid Cloudflare JSON response'); }\n        const bytes = new Uint8Array(await response.arrayBuffer()); let binary = ''; for (const b of bytes) binary += String.fromCharCode(b); return btoa(binary);\n    }\n    const response = await fetch('/api/generate-image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });\n    if (!response.ok) { const errorData = await response.json(); throw new Error(errorData.error || 'Failed to generate image via Cloudflare'); }\n    const data = await response.json(); return data.image;\n}\n\n`;
svc = replaceBetween(svc, 'async function generateCloudflareImage', 'function cleanJson', cfFn);
fs.writeFileSync('services/geminiService.ts', svc);

// Add temporary package metadata/dependencies for native builds without changing the original app architecture.
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
pkg.name = 'mt-eps-topik';
pkg.version = '1.0.0';
pkg.main = 'electron/main.cjs';
pkg.build = {
  appId: 'com.mteps.topik',
  productName: 'MT EPS TOPIK',
  directories: { output: 'release', buildResources: 'build' },
  files: ['dist/**/*', 'electron/**/*', 'package.json'],
  asar: true,
  win: { target: ['nsis', 'portable'], icon: 'build/icon.svg', artifactName: 'MT-EPS-TOPIK-${version}-${arch}.${ext}' },
  nsis: { oneClick: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, createStartMenuShortcut: true, shortcutName: 'MT EPS TOPIK' }
};
fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
