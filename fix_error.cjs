const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

const oldErrorLogic = `    // Add helpful hint about quota if detected
    if (errMsg.includes("429") || errMsg.includes("quota")) {
        errMsg += " (Tried all available models but quota is exceeded for this Key. Please switch API Key.)";
    }`;

const newErrorLogic = `    // Add helpful hint about quota if detected
    if (errMsg.includes("429") || errMsg.includes("quota")) {
        errMsg = "Quota Exceeded: The API key has reached its usage limit. Please try again later or use a different API key.";
    } else if (errMsg.includes("403") || errMsg.includes("PERMISSION_DENIED")) {
        errMsg = "Permission Denied: Your API key does not have access to these Gemini models. Please ensure the 'Generative Language API' is enabled in your Google Cloud Project and your key has the right permissions.";
    }`;

code = code.replace(oldErrorLogic, newErrorLogic);
fs.writeFileSync(path, code);
console.log("Updated error handling!");
