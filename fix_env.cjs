const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

code = code.replace(/process\.env\.API_KEY/g, "import.meta.env.VITE_GEMINI_API_KEY || import.meta.env.VITE_API_KEY");
code = code.replace(/process\.env\.GLM_API_KEY/g, "import.meta.env.VITE_GLM_API_KEY");

fs.writeFileSync(path, code);
console.log("Updated ENV vars!");
