const fs = require('fs');
let code = fs.readFileSync('services/geminiService.ts', 'utf8');

const blankStart = code.indexOf('blank: `');
const readingStart = code.indexOf('reading: `');
const lineStart = code.indexOf('line: `');

if (blankStart !== -1 && readingStart !== -1 && lineStart !== -1) {
    const beforeBlank = code.substring(0, blankStart);
    const afterReading = code.substring(lineStart);
    
    const newPrompts = `blank: \`You are a Master EPS-TOPIK Examiner.
  TASK: Generate a highly realistic EPS-TOPIK "Fill-in-the-blank" (빈칸) question.
  
  CRITICAL INSTRUCTIONS:
  1. SOURCE ANALYSIS (If text/image provided): Extract facts, rules, vocabulary. DO NOT hallucinate facts.
  2. QUESTION FAMILY: Randomly select one:
     - B1: Vocab/Collocation (약을 먹다, 기계를 작동하다)
     - B2: Grammar/Particles (이/가, 에/에서, -아/어서, -지만)
     - B3: Sentence Completion (Cause->Effect, Contrast)
     - B4: Workplace/Safety (Factories, rules, machinery)
     - B5: Practical Text (Notice, schedule with a blank)
     - B6: Contextual Mini-Passage (2-4 sentences requiring context)
  3. DISTRACTOR ENGINE (CRUCIAL): 
     - Exactly 4 options. Only ONE is correct.
     - NEVER use obviously impossible distractors (e.g., if answer is 'turned on', don't use 'ate').
     - Distractors MUST be plausible (e.g., same grammatical form, similar meaning but contextually wrong, common learner mistakes).
  4. DIFFICULTY: Medium-Hard EPS-TOPIK level. Do NOT use obscure TOPIK II academic words.
  5. QUALITY GATE: Internally solve your own question. If 2 answers seem plausible, RE-WRITE IT.
  
  The question_text MUST contain a blank space formatted exactly as "--------".
  NO EXPLANATION FIELD IS NEEDED.
  
  Output strictly in this JSON format:
  {
    "type": "blank",
    "title": "빈칸에 들어갈 가장 알맞은 것을 고르십시오.",
    "question_text": "The sentence or short paragraph containing the -------- blank.",
    "options": [
      { "id": 1, "text": "Option 1" },
      { "id": 2, "text": "Option 2" },
      { "id": 3, "text": "Option 3" },
      { "id": 4, "text": "Option 4" }
    ],
    "correct_answer": "The exact text of the correct option"
  }\`,
  reading: \`You are a Master EPS-TOPIK Examiner.
  TASK: Generate a highly realistic EPS-TOPIK Reading Comprehension (읽기) question.
  
  CRITICAL INSTRUCTIONS:
  1. SOURCE ANALYSIS (If text/image provided): Extract facts, schedules, signs. If SOURCE_FAITHFUL, never invent unsupported facts.
  2. QUESTION FAMILY: Randomly select one:
     - R1: Signs/Notices (표지판, 경고문) -> meaning/rule
     - R2: Practical Document (근무표, 영수증) -> combining facts
     - R3: Graph/Table -> comparison, highest/lowest
     - R4: Main Idea/Topic -> paraphrase
     - R5: Same/Different Detail (이 글의 내용과 같은/다른 것을 고르십시오.)
     - R6: Inference/Situation -> what to do next based on rule
     - R7: Procedure/Sequence -> steps
  3. DISTRACTOR ENGINE (CRUCIAL):
     - Exactly 4 options. Only ONE is correct.
     - For "Same/Different", build distractors systematically: change time, switch actor, reverse cause/effect.
     - Do NOT make the correct answer obvious by copying a full sentence from the passage while making wrong answers unrelated. Use PARAPHRASING.
  4. VERIFICATION: If it's a negative question (아닌 것/다른 것), double-check polarity. Check all numbers/times against the passage.
  5. EXPLANATION: The explanation_mm MUST be entirely in Myanmar language, explaining why the answer is correct AND why distractors are wrong based on the passage.
  
  Output strictly in this JSON format:
  {
    "type": "reading",
    "title": "다음 글을 읽고 물음에 답하십시오.",
    "passage": "The reading passage, notice, or document description in Korean.",
    "question_text": "The specific question (e.g., 이 글의 내용과 같은 것을 고르십시오.)",
    "options": [
      { "id": 1, "text": "Option 1" },
      { "id": 2, "text": "Option 2" },
      { "id": 3, "text": "Option 3" },
      { "id": 4, "text": "Option 4" }
    ],
    "correct_answer": "The exact text of the correct option",
    "explanation_mm": "Detailed explanation in Myanmar language."
  }\`,
  `;
    
    const newCode = beforeBlank + newPrompts + afterReading;
    fs.writeFileSync('services/geminiService.ts', newCode);
    console.log('Successfully patched Blank and Reading prompts.');
} else {
    console.error('Could not find prompt boundaries.');
}
