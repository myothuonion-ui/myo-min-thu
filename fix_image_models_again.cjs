const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

const oldImageModels = `const IMAGE_GEN_MODELS = [
    'gemini-3.1-flash-lite-image',
    'gemini-3.1-flash-image',
    'gemini-3-pro-image'
];`;

const newImageModels = `const IMAGE_GEN_MODELS = [
    'gemini-3.1-flash-image',
    'gemini-3.1-flash-image-preview',
    'gemini-3-pro-image',
    'gemini-2.5-flash-image',
    'gemini-2.0-flash-image'
];`;

if (code.includes(oldImageModels)) {
    code = code.replace(oldImageModels, newImageModels);
    fs.writeFileSync(path, code);
    console.log("Restored IMAGE_GEN_MODELS!");
} else {
    console.log("Could not find old string to replace. Current models:");
    const match = code.match(/const IMAGE_GEN_MODELS = \[[\s\S]*?\];/);
    if (match) {
        code = code.replace(match[0], newImageModels);
        fs.writeFileSync(path, code);
        console.log("Force replaced IMAGE_GEN_MODELS!");
    }
}
