const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

const oldImageModels = `const IMAGE_GEN_MODELS = [
    'gemini-3.1-flash-image',
    'gemini-3.1-flash-image-preview',
    'gemini-3-pro-image',
    'gemini-2.5-flash-image'
];`;

const newImageModels = `const IMAGE_GEN_MODELS = [
    'gemini-3.1-flash-lite-image',
    'gemini-3.1-flash-image',
    'gemini-3-pro-image'
];`;

code = code.replace(oldImageModels, newImageModels);
fs.writeFileSync(path, code);
console.log("Updated IMAGE_GEN_MODELS!");
