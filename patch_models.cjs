const fs = require('fs');
let code = fs.readFileSync('services/geminiService.ts', 'utf8');

// Replace the TEXT_MODELS array with the new hierarchy
const oldModels = /const TEXT_MODELS = \[\s*'gemini-flash-lite-latest',\s*'gemini-2\.5-flash-lite',\s*'gemini-3\.5-flash-lite',\s*'gemini-flash-latest',\s*'gemini-2\.5-flash',\s*'gemini-2\.0-flash',\s*'gemini-1\.5-flash',\s*'gemini-2\.5-pro',\s*'gemini-pro-latest',\s*'gemini-1\.5-pro'\s*\];/m;

const newModels = `const TEXT_MODELS = [
  'gemini-3.1-pro-preview',
  'gemini-3.7-flash',
  'gemini-3.5-flash-lite'
];`;

code = code.replace(oldModels, newModels);
fs.writeFileSync('services/geminiService.ts', code);
console.log('Patched TEXT_MODELS');
