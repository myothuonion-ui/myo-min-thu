const fs = require('fs');
let code = fs.readFileSync('services/geminiService.ts', 'utf8');

code = code.replace(
`  "examples": [
    { "kr": "Korean example 1", "mm": "Myanmar translation 1" },
    { "kr": "Korean example 2", "mm": "Myanmar translation 2" }
  ]`,
`  "examples": [
    { "kr": "Korean example 1", "mm": "Myanmar translation 1" },
    { "kr": "Korean example 2", "mm": "Myanmar translation 2" },
    { "kr": "Korean example 3", "mm": "Myanmar translation 3" }
  ]`);

code = code.replace(
`  "examples": [
    { "korean": "Sentence", "myanmar": "Translation", "type": "correct", "note": "..." }
  ]`,
`  "examples": [
    { "korean": "Sentence 1", "myanmar": "Translation 1", "type": "correct", "note": "..." },
    { "korean": "Sentence 2", "myanmar": "Translation 2", "type": "incorrect", "note": "..." },
    { "korean": "Sentence 3", "myanmar": "Translation 3", "type": "correct", "note": "..." }
  ]`);

fs.writeFileSync('services/geminiService.ts', code);
console.log('Fixed examples count in grammar modes');
