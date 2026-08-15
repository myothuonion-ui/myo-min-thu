const fs = require('fs');
let code = fs.readFileSync('services/geminiService.ts', 'utf8');

const oldLine = `  line: \`You are a TOPIK Tutor.
Analyze the provided sentence or paragraph and explain it line by line.
Format:
{
  "type": "line",
  "title": "Line Analysis",
  "question_text": "The sentence.",
  "explanation_mm": "Detailed Myanmar explanation of the sentence structure and meaning."
}\`,`;

const newLine = `  line: \`You are an EPS-TOPIK Question Generator.
Create a multiple choice question based on the input.
Format:
{
  "type": "line",
  "title": "질문에 답하십시오.",
  "question_text": "The main question or passage.",
  "options": [
    { "id": 1, "text": "Option 1" },
    { "id": 2, "text": "Option 2" },
    { "id": 3, "text": "Option 3" },
    { "id": 4, "text": "Option 4" }
  ],
  "correct_answer": "The correct option text",
  "explanation_mm": "Explanation in Myanmar."
}\`,`;

const oldSimpleLine = `  simple_line: \`You are a Translator.
Translate the text simply and clearly.
Format:
{
  "type": "simple_line",
  "title": "Translation",
  "question_text": "The Korean text",
  "explanation_mm": "Simple Myanmar translation."
}\`,`;

const newSimpleLine = `  simple_line: \`You are an EPS-TOPIK Question Generator.
Create a clean multiple choice question based on the input.
Format:
{
  "type": "simple_line",
  "title": "질문에 답하십시오.",
  "question_text": "The main question or passage.",
  "options": [
    { "id": 1, "text": "Option 1" },
    { "id": 2, "text": "Option 2" },
    { "id": 3, "text": "Option 3" },
    { "id": 4, "text": "Option 4" }
  ],
  "correct_answer": "The correct option text",
  "explanation_mm": "Explanation in Myanmar."
}\`,`;

code = code.replace(oldLine, newLine);
code = code.replace(oldSimpleLine, newSimpleLine);

fs.writeFileSync('services/geminiService.ts', code);
console.log('Fixed line and simple_line prompts');
