const fs = require('fs');
let code = fs.readFileSync('services/geminiService.ts', 'utf8');

const target1 = `export const generateFlashcardContent = async (
  apiKey: string,
  prompt: string,
  mode: FlashcardType,
  imageData?: { mimeType: string; base64: string } | null,
  glmApiKey?: string,
  cfAccountId?: string,
  cfApiToken?: string
): Promise<FlashcardContent> => {
  try {
    const finalPrompt = prompt || (imageData ? "Please analyze this image." : "");
    const actualGlmKey = (glmApiKey || "").trim() || import.meta.env.VITE_GLM_API_KEY;`;

const replace1 = `export const generateFlashcardContent = async (
  apiKey: string,
  prompt: string,
  mode: FlashcardType,
  imageData?: { mimeType: string; base64: string } | null,
  glmApiKey?: string,
  cfAccountId?: string,
  cfApiToken?: string
): Promise<FlashcardContent> => {
  try {
    // Sanitize keys to prevent "non ISO-8859-1 code point" Header errors from fetch
    const cleanApiKey = (apiKey || "").replace(/[^\\x20-\\x7E]/g, '').trim();
    const cleanGlmKey = ((glmApiKey || "").trim() || import.meta.env.VITE_GLM_API_KEY || "").replace(/[^\\x20-\\x7E]/g, '').trim();
    const cleanCfAccId = (cfAccountId || "").replace(/[^\\x20-\\x7E]/g, '').trim();
    const cleanCfToken = (cfApiToken || "").replace(/[^\\x20-\\x7E]/g, '').trim();

    apiKey = cleanApiKey;
    glmApiKey = cleanGlmKey;
    cfAccountId = cleanCfAccId;
    cfApiToken = cleanCfToken;

    const finalPrompt = prompt || (imageData ? "Please analyze this image." : "");
    const actualGlmKey = cleanGlmKey;`;

code = code.replace(target1, replace1);
fs.writeFileSync('services/geminiService.ts', code);
console.log('Fixed API key sanitization');
