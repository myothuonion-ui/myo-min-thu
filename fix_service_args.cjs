const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

const oldSig = `export const generateFlashcardContent = async (
  input: string, 
  mode: string, 
  imageData?: { base64: string, mimeType: string } | null,
  history?: string[], // Added history for motivation
  customApiKey?: string, // NEW: Optional Custom API Key
  glmApiKey?: string // NEW: GLM-5.2 API Key
): Promise<FlashcardContent> => {`;

const newSig = `export const generateFlashcardContent = async (
  input: string, 
  mode: string, 
  imageData?: { base64: string, mimeType: string } | null,
  history?: string[], // Added history for motivation
  customApiKey?: string, // NEW: Optional Custom API Key
  glmApiKey?: string, // NEW: GLM-5.2 API Key
  cfAccountId?: string, // NEW: Cloudflare Account ID
  cfApiToken?: string // NEW: Cloudflare API Token
): Promise<FlashcardContent> => {`;

if (code.includes(oldSig)) {
    code = code.replace(oldSig, newSig);
    fs.writeFileSync(path, code);
    console.log("Updated signature");
} else {
    console.log("Could not find signature");
}
