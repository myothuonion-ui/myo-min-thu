const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

code = code.replace(
  "const TEXT_MODELS = [\n    'gemini-2.5-pro', // Primary: Pro\n    'gemini-2.5-flash',\n    'gemini-2.0-flash',\n    'gemini-1.5-pro'\n];",
  "const TEXT_MODELS = [\n    'gemini-3.1-pro-preview',\n    'gemini-3.1-pro',\n    'gemini-3.0-pro',\n    'gemini-2.5-pro',\n    'gemini-2.5-flash',\n    'gemini-2.0-flash'\n];"
);

fs.writeFileSync(path, code);
console.log("Updated TEXT_MODELS!");
