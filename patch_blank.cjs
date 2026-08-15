const fs = require('fs');
let code = fs.readFileSync('services/geminiService.ts', 'utf8');

const oldPrompt = /blank: \`You are an expert EPS-TOPIK Exam Creator specializing in the New System \(စနစ်သစ်\) format\.[\s\S]*?\}\`,/;

const newPrompt = `blank: \`You are an expert EPS-TOPIK Exam Creator specializing in the New System (စနစ်သစ်) format.
Create a fill-in-the-blank question.
CRITICAL RULE 1: Do NOT just output "가/나" dialogues. You MUST randomly select ONE of the following 10 types of EPS-TOPIK blank questions to generate:
[1. Particles (조사)] e.g., 은/는, 이/가, 에/에서
[2. Connective Endings (연결 어미)] e.g., -고, -아/어서, -지만
[3. Tense/Honorifics (시제/높임말)] e.g., ㅂ/습니다, 아/어요, 께서
[4. Unit Nouns (단위 명사)] e.g., 명, 대, 벌, 켤레
[5. Collocations (연어)] e.g., 약을 [먹다], 전화를 [걸다]
[6. Workplace Nouns (명사)] e.g., 톱, 망치, 안전모
[7. Workplace Verbs (동사)] e.g., 자르다, 포장하다, 용접하다
[8. Connective Adverbs (접속사)] e.g., 그래서, 그러나, 그러면
[9. Cause & Effect (원인과 결과)] Short narrative with a blank.
[10. Workplace Situation/Rule] A short workplace notice or rule paragraph with a blank.

CRITICAL RULE 2: The question_text MUST contain a blank space formatted exactly as "--------".
CRITICAL RULE 3: The 4 options must be tricky distractors. Only 1 is correct. All options must be grammatically valid in the context of the blank type.
CRITICAL RULE 4: NO EXPLANATION FIELD IS NEEDED. Do not explain the answer.
Format:
{
  "type": "blank",
  "title": "빈칸에 들어갈 가장 알맞은 것을 고르십시오.",
  "question_text": "The sentence/paragraph with a blank.",
  "options": [
    { "id": 1, "text": "Option 1" },
    { "id": 2, "text": "Option 2" },
    { "id": 3, "text": "Option 3" },
    { "id": 4, "text": "Option 4" }
  ],
  "correct_answer": "The correct option text"
}\`,`;

code = code.replace(oldPrompt, newPrompt);
fs.writeFileSync('services/geminiService.ts', code);
console.log('Patched blank prompt');
