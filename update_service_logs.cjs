const fs = require('fs');
let code = fs.readFileSync('services/geminiService.ts', 'utf8');

// Add onProgress to signature
const sigOld = `export const generateFlashcardContent = async (
  prompt: string,
  mode: FlashcardType,
  imageData?: { mimeType: string; base64: string } | null,
  motivationHistory?: string[],
  apiKey?: string,
  glmApiKey?: string,
  cfAccountId?: string,
  cfApiToken?: string
): Promise<FlashcardContent> => {`;

const sigNew = `export interface LogEntry { step: string; model: string; status: 'running' | 'done' | 'error'; time: string; }

export const generateFlashcardContent = async (
  prompt: string,
  mode: FlashcardType,
  imageData?: { mimeType: string; base64: string } | null,
  motivationHistory?: string[],
  apiKey?: string,
  glmApiKey?: string,
  cfAccountId?: string,
  cfApiToken?: string,
  onProgress?: (log: LogEntry) => void
): Promise<FlashcardContent> => {
  const addLog = (step: string, model: string, status: 'running' | 'done' | 'error') => {
      if (onProgress) {
          onProgress({ step, model, status, time: new Date().toLocaleTimeString() });
      }
  };
`;

code = code.replace(sigOld, sigNew);

// Add logs in Image Remaster
code = code.replace(
    'const analysisRes = await generateWithFallback(cleanApiKey, analyzeParts, {}, false);',
    'addLog("Analyzing Image", "Gemini Vision", "running");\n        const analysisRes = await generateWithFallback(cleanApiKey, analyzeParts, {}, false);\n        addLog("Analyzing Image", "Gemini Vision", "done");'
);
code = code.replace(
    'const generatedImageBase64 = await generateCloudflareImage(cfPrompt, cleanCfAccId, cleanCfToken, imageData.base64);',
    'addLog("Remastering Image", "Cloudflare FLUX.2", "running");\n        const generatedImageBase64 = await generateCloudflareImage(cfPrompt, cleanCfAccId, cleanCfToken, imageData.base64);\n        addLog("Remastering Image", "Cloudflare FLUX.2", "done");'
);

// Add logs in Normalization
code = code.replace(
    'const ocrRes = await generateWithFallback(cleanApiKey, ocrParts, {}, false);',
    'addLog("Extracting Text (OCR)", "Gemini Vision", "running");\n        const ocrRes = await generateWithFallback(cleanApiKey, ocrParts, {}, false);\n        addLog("Extracting Text (OCR)", "Gemini Vision", "done");'
);
code = code.replace(
    'const normRes = await generateWithFallback(cleanApiKey, normParts, {}, false);',
    'addLog("Normalizing Input", "Gemini", "running");\n        const normRes = await generateWithFallback(cleanApiKey, normParts, {}, false);\n        addLog("Normalizing Input", "Gemini", "done");'
);

// Add logs in Quiz Word
code = code.replace(
    'const targetRes = await generateWithFallback(cleanApiKey, targetWordParts, {}, false);',
    'addLog("Extracting Target Word", "Gemini", "running");\n        const targetRes = await generateWithFallback(cleanApiKey, targetWordParts, {}, false);\n        addLog("Extracting Target Word", "Gemini", "done");'
);
code = code.replace(
    'const imgPromptRes = await generateWithFallback(cleanApiKey, imgPromptParts, {}, false);',
    'addLog("Writing Image Prompt", "Gemini", "running");\n        const imgPromptRes = await generateWithFallback(cleanApiKey, imgPromptParts, {}, false);\n        addLog("Writing Image Prompt", "Gemini", "done");'
);
code = code.replace(
    'quizJsonStr = await callGlmBrain(cleanGlmKey, brainPrompt);',
    'addLog("Generating Quiz", "Nvidia z-ai/glm-5.2", "running");\n                quizJsonStr = await callGlmBrain(cleanGlmKey, brainPrompt);\n                addLog("Generating Quiz", "Nvidia z-ai/glm-5.2", "done");'
);
code = code.replace(
    'const fbRes = await generateWithFallback(cleanApiKey, [{text: brainPrompt}], { responseMimeType: "application/json" }, false);',
    'addLog("Generating Quiz", "Gemini (Fallback)", "running");\n                const fbRes = await generateWithFallback(cleanApiKey, [{text: brainPrompt}], { responseMimeType: "application/json" }, false);\n                addLog("Generating Quiz", "Gemini (Fallback)", "done");'
);
code = code.replace(
    'const fbRes = await generateWithFallback(cleanApiKey, [{text: `Generate a vocabulary quiz for the Korean word "${targetWord}".\\n\\nStrictly follow this JSON format:\\n${sysPrompt}`}], { responseMimeType: "application/json" }, false);',
    'addLog("Generating Quiz", "Gemini", "running");\n            const fbRes = await generateWithFallback(cleanApiKey, [{text: `Generate a vocabulary quiz for the Korean word "${targetWord}".\\n\\nStrictly follow this JSON format:\\n${sysPrompt}`}], { responseMimeType: "application/json" }, false);\n            addLog("Generating Quiz", "Gemini", "done");'
);
code = code.replace(
    'finalImage = await generateCloudflareImage(cfPrompt, cleanCfAccId, cleanCfToken);',
    'addLog("Drawing Quiz Image", "Cloudflare FLUX.2", "running");\n                finalImage = await generateCloudflareImage(cfPrompt, cleanCfAccId, cleanCfToken);\n                addLog("Drawing Quiz Image", "Cloudflare FLUX.2", "done");'
);

// Add logs in Reasoning
code = code.replace(
    'reasoningJson = await callGlmBrain(cleanGlmKey, brainPrompt);',
    'addLog("Brainstorming Content", "Nvidia z-ai/glm-5.2", "running");\n            reasoningJson = await callGlmBrain(cleanGlmKey, brainPrompt);\n            addLog("Brainstorming Content", "Nvidia z-ai/glm-5.2", "done");'
);
code = code.replace(
    'const brainRes = await generateWithFallback(cleanApiKey, brainParts, { responseMimeType: "application/json" }, false);\n            reasoningJson = brainRes.candidates?.[0]?.content?.parts?.[0]?.text || "";\n        }',
    'addLog("Brainstorming Content", "Gemini (Fallback)", "running");\n            const brainRes = await generateWithFallback(cleanApiKey, brainParts, { responseMimeType: "application/json" }, false);\n            reasoningJson = brainRes.candidates?.[0]?.content?.parts?.[0]?.text || "";\n            addLog("Brainstorming Content", "Gemini (Fallback)", "done");\n        }'
);
code = code.replace(
    'const brainRes = await generateWithFallback(cleanApiKey, brainParts, { responseMimeType: "application/json" }, false);\n        reasoningJson = brainRes.candidates?.[0]?.content?.parts?.[0]?.text || "";\n    }',
    'addLog("Brainstorming Content", "Gemini", "running");\n        const brainRes = await generateWithFallback(cleanApiKey, brainParts, { responseMimeType: "application/json" }, false);\n        reasoningJson = brainRes.candidates?.[0]?.content?.parts?.[0]?.text || "";\n        addLog("Brainstorming Content", "Gemini", "done");\n    }'
);

// Add logs in Final Review
code = code.replace(
    'const reviewRes = await generateWithFallback(cleanApiKey, reviewParts, { responseMimeType: "application/json" }, false);',
    'addLog("Finalizing & Translating", "Gemini", "running");\n    const reviewRes = await generateWithFallback(cleanApiKey, reviewParts, { responseMimeType: "application/json" }, false);\n    addLog("Finalizing & Translating", "Gemini", "done");'
);

fs.writeFileSync('services/geminiService.ts', code);
console.log('Fixed services/geminiService.ts with logs');
