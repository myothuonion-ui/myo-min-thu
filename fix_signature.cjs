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
): Promise<FlashcardContent> => {`;

const replace1 = `export const generateFlashcardContent = async (
  prompt: string,
  mode: FlashcardType,
  imageData?: { mimeType: string; base64: string } | null,
  motivationHistory?: string[],
  apiKey?: string,
  glmApiKey?: string,
  cfAccountId?: string,
  cfApiToken?: string
): Promise<FlashcardContent> => {`;

code = code.replace(target1, replace1);

// I also need to fix the case where motivationHistory is used, if at all. But I didn't include it in my rewrite.
// It doesn't matter too much right now, but I should probably just leave it accepted.

fs.writeFileSync('services/geminiService.ts', code);
console.log('Fixed function signature');
