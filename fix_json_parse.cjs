const fs = require('fs');
let code = fs.readFileSync('services/geminiService.ts', 'utf8');

code = code.replace(
  'jsonResponse = JSON.parse(finalJsonStr);',
  'jsonResponse = JSON.parse(cleanJson(finalJsonStr));'
);

fs.writeFileSync('services/geminiService.ts', code);
console.log('Fixed JSON.parse for finalJsonStr');
