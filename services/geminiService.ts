import { GoogleGenAI } from '@google/genai';
import { FlashcardContent, FlashcardType } from '../types';
import { assertValidGeneratedContent } from './generationValidationService';
import { DEFAULT_NVIDIA_MODEL, getBrainLevel, getProviderSettings } from './appSettingsService';
import { GEMINI_TEXT_MODELS } from '../supabase/functions/_shared/gemini-models';
import {
  STATIC_EXAM_SYSTEM_PREFIX,
  buildAutoRepairPrompt,
  buildUnifiedSinglePrompt,
  normalizeBrainLevel,
  normalizedTemperatureFor,
  shuffleQuestionOptions,
  validateExamQuestionCode,
  type BrainLevel,
} from '../supabase/functions/_shared/exam-brain';
import { callTextProvider, resolveGenerationPlan, resolveProviderCredential } from './providerChatService';

// Models ordered with the user-verified latest flash-lite and flash models first
const TEXT_MODELS = GEMINI_TEXT_MODELS;

const IMAGE_GEN_MODELS = [
  'gemini-2.5-flash-image',
  'gemini-3.1-flash-image',
  'gemini-2.5-pro',
  'gemini-2.0-pro-exp-02-05',
  'gemini-1.5-pro',
  'gemini-flash-lite-latest',
  'gemini-2.0-flash'
];

const CARD_FIT_CONTRACT = `CARD FIT CONTRACT (mandatory):
- Keep titles/patterns under 60 characters.
- Keep question_text under 180 characters and every option under 90 characters.
- Keep a reading passage under 600 characters.
- Keep Myanmar explanations under 700 characters.
- Use at most 3 examples and at most 6 vocabulary/meaning rows.
- Prefer concise natural wording. Never truncate a word, sentence, or explanation.`;

const SYSTEM_PROMPTS: Record<string, string> = {
  vocab: `You are an expert EPS-TOPIK Exam Creator specializing in the New System (စနစ်သစ်) format.
Create a vocabulary card.
STRICT RULE: All meanings and explanations MUST be entirely in Myanmar language. Do not use English.
CRITICAL RULE: All example sentences MUST be strongly related to workplace contexts (factory, construction, agriculture, safety, etc.).
Format:
{
  "type": "vocab",
  "korean_word": "Korean word",
  "pronunciation": "Pronunciation in Korean (e.g. [발음])",
  "meaning_mm": "Direct Myanmar meaning",
  "example_kr": "Workplace-related Korean example sentence",
  "example_mm": "Myanmar translation of the example",
  "tip": "Optional usage note or context in Myanmar"
}`,
  grammar: `You are an expert EPS-TOPIK Exam Creator specializing in the New System (စနစ်သစ်) format.
Create a grammar card.
STRICT RULE: All meanings, usage rules, and translations MUST be entirely in Myanmar language. Do not use English.
CRITICAL RULE: All example sentences MUST be strongly related to workplace contexts (factory, construction, agriculture, safety, etc.).
Format:
{
  "type": "grammar",
  "pattern": "Grammar pattern (e.g., -아/어서)",
  "meaning_mm": "Myanmar meaning",
  "usage_mm": "Usage rules in Myanmar",
  "structure": "Structure (e.g., V + 아/어서)",
  "examples": [
    { "kr": "Workplace-related Korean example 1", "mm": "Myanmar translation 1" },
    { "kr": "Workplace-related Korean example 2", "mm": "Myanmar translation 2" },
    { "kr": "Workplace-related Korean example 3", "mm": "Myanmar translation 3" }
  ]
}`,
  blank: `You are a Master EPS-TOPIK Examiner.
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
  
  The question_text MUST place "--------" MID-SENTENCE (connective clause, particle/collocation, or contextual phrase). NEVER put "--------" at a lazy sentence-final "...습니다" ending on Medium or Hard.
  Keep "explanation_mm" as a concise 1-sentence Myanmar summary (<= 140 chars) for JSON/DB storage only.
  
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
  }`,
  reading: `You are a Master EPS-TOPIK Examiner.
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
  5. EXPLANATION: Keep "explanation_mm" as a concise 1-sentence Myanmar summary (<= 140 chars) for JSON/DB storage only. Never print explanations on the visual card.
  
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
    "explanation_mm": "Concise 1-sentence summary in Myanmar (<= 140 chars)."
  }`,
  line: `You are an expert EPS-TOPIK Exam Creator specializing in the New System (စနစ်သစ်) format.
Create a grammar or particle check question using the underline format.
CRITICAL RULE: Do NOT provide a passage or separate question text. The title IS the question: "다음 중 밑줄 친 부분이 맞는 것은 무엇입니까?".
CRITICAL RULE: All 4 options MUST be complete Korean sentences.
CRITICAL RULE: In EACH option, you MUST wrap a specific grammar point or particle in <u>...</u> (e.g., <u>가</u>, <u>오고</u>).
CRITICAL RULE: 3 of the options must contain intentional grammar/particle mistakes that foreigners often make. Only 1 option must be perfectly correct.
STRICT RULE: The explanation_mm MUST be entirely in Myanmar language. Do not use English.
Format:
{
  "type": "line",
  "title": "다음 중 밑줄 친 부분이 맞는 것은 무엇입니까?",
  "question_text": "",
  "options": [
    { "id": 1, "text": "Incorrect sentence with <u>mistake</u>" },
    { "id": 2, "text": "Correct sentence with <u>correct grammar</u>" },
    { "id": 3, "text": "Incorrect sentence with <u>mistake</u>" },
    { "id": 4, "text": "Incorrect sentence with <u>mistake</u>" }
  ],
  "correct_answer": "The correct option text",
  "explanation_mm": "Detailed explanation in Myanmar of why the 3 options are wrong and 1 is right."
}`,
  simple_line: `You are an expert EPS-TOPIK Exam Creator specializing in the New System (စနစ်သစ်) format.
Create a grammar or particle check question using the underline format (optimized for Google Forms).
CRITICAL RULE: The title IS the question: "다음 중 밑줄 친 부분이 맞는 것은 무엇입니까?".
CRITICAL RULE: All 4 options MUST be complete Korean sentences with <u>...</u> wrapping the target grammar/particle.
CRITICAL RULE: 3 of the options must contain intentional grammar/particle mistakes. Only 1 option must be perfectly correct.
STRICT RULE: The explanation_mm MUST be entirely in Myanmar language. Do not use English.
Format:
{
  "type": "simple_line",
  "title": "다음 중 밑줄 친 부분이 맞는 것은 무엇입니까?",
  "question_text": "",
  "options": [
    { "id": 1, "text": "Incorrect sentence with <u>mistake</u>" },
    { "id": 2, "text": "Correct sentence with <u>correct grammar</u>" },
    { "id": 3, "text": "Incorrect sentence with <u>mistake</u>" },
    { "id": 4, "text": "Incorrect sentence with <u>mistake</u>" }
  ],
  "correct_answer": "The correct option text",
  "explanation_mm": "Detailed explanation in Myanmar."
}`,
  multi_meaning: `You are a Vocabulary Expert specializing in EPS-TOPIK.
Explain a Korean word that has multiple meanings in practical contexts.
STRICT RULE: All translations MUST be entirely in Myanmar language. Do not use English.
Format:
{
  "type": "multi_meaning",
  "title": "Multi-Meaning Word",
  "word_list": [
    { "korean": "Meaning 1 in context", "myanmar": "Myanmar translation" },
    { "korean": "Meaning 2 in context", "myanmar": "Myanmar translation" }
  ]
}`,
  motivation: `You are a Motivation Coach for EPS-TOPIK students preparing to work in Korea.
Provide an inspiring Korean quote relevant to their hard work and dreams.
STRICT RULE: All meanings and explanations MUST be entirely in Myanmar language. Do not use English.
Format:
{
  "type": "motivation",
  "korean_quote": "Korean Quote",
  "vocab_list": [
     { "word": "Korean Word", "meaning": "Myanmar meaning" }
  ],
  "author": "Author Name",
  "background_theme": "sky"
}`,
  explanation: `You are an EPS-TOPIK Question Analyst.
Explain the answer to a question clearly and accurately.
STRICT RULE: All explanations and translations MUST be entirely in Myanmar language. Do not use English.
CRITICAL RULE: You MUST explain why the correct answer is right AND you MUST explain why the other 3 options are wrong.
Format:
{
  "type": "explanation",
  "question_title": "Question Summary",
  "correct_answer": "The correct option",
  "why_correct_mm": "Detailed explanation of the correct answer in Myanmar",
  "why_wrong_mm": "Detailed explanation of why the other options are wrong (in Myanmar)",
  "key_vocab": [
    { "word": "Word", "meaning": "Meaning in Myanmar" }
  ]
}`,
  traditional: `You are a Korean Cultural Expert.
Explain a Korean tradition or workplace culture common in EPS-TOPIK.
STRICT RULE: All translations and explanations MUST be entirely in Myanmar language. Do not use English.
Format:
{
  "type": "traditional",
  "title": "Title (Korean)",
  "title_meaning_mm": "Title Meaning (Myanmar)",
  "korean_passage": "The description in Korean",
  "vocab_list": [
     { "word": "Korean Word", "meaning": "Myanmar Meaning" }
  ]
}`,
  explain_line: `You are an EPS-TOPIK Question Analyst.
Explain the grammar/particle mistakes in the underline question.
STRICT RULE: All explanations and context MUST be entirely in Myanmar language. Do not use English.
CRITICAL RULE: You MUST analyze all 4 options, explaining why the correct one is grammatically right, and what specific grammar/particle errors exist in the 3 wrong options.
Format:
{
  "type": "explain_line",
  "question_text": "The main question sentence or title",
  "target_word": "The correct option",
  "correct_synonym": "Correct grammar point",
  "meaning_comparison_mm": "Explanation of the correct grammar in Myanmar",
  "context_mm": "Context explained in Myanmar",
  "other_options_analysis": [
    { "option": "Option 1 (Wrong sentence)", "why_wrong_mm": "Why the grammar is wrong (in Myanmar)" }
  ]
}`,
  grammar_comparison: `You are a Grammar Expert for EPS-TOPIK.
Compare two similar grammar points.
STRICT RULE: All explanations and translations MUST be entirely in Myanmar language. Do not use English.
Format:
{
  "type": "grammar_comparison",
  "grammar1": "G1",
  "grammar2": "G2",
  "title": "G1 vs G2",
  "comparison_table": [
    { "feature": "Feature in Myanmar", "g1": "...", "g2": "..." }
  ],
  "key_differences": [
    "Difference 1 in Myanmar"
  ],
  "examples": [
    { "korean": "Sentence 1", "myanmar": "Translation 1", "type": "correct", "note": "Note in Myanmar" }
  ]
}`,
  quiz_word: `You are an EPS-TOPIK Vocabulary Quiz Generator.
Create a spelling/vocabulary puzzle.
Format:
{
  "type": "quiz_word",
  "target_word": "낚시하다",
  "instruction": "3. 빈칸에 들어갈 가장 알맞은 것을 고르십시오.",
  "puzzle_chars": ["낚", "시", "", "다"], 
  "options": [
    { "id": 1, "text": "하" },
    { "id": 2, "text": "가" },
    { "id": 3, "text": "나" },
    { "id": 4, "text": "라" }
  ]
}`,
  image_enhance: ``
};

// Safe key sanitizer to remove unprintable and unicode characters
function sanitizeKey(k?: string): string {
  if (!k) return "";
  return k.replace(/[^\x20-\x7E]/g, '').trim();
}

async function generateWithFallback(apiKey: string, contentParts: any[], config: any, isImageGen: boolean) {
    const cleanKey = sanitizeKey(apiKey);
    if (!cleanKey) {
        throw new Error("API key is missing. Please provide a valid Gemini API key.");
    }

    const preferredGemini = getProviderSettings().geminiModel;
    const models = isImageGen
      ? IMAGE_GEN_MODELS
      : Array.from(new Set([preferredGemini, ...TEXT_MODELS].filter(Boolean)));
    let lastError = null;

    for (const model of models) {
        try {
            console.log(`Trying Gemini model: ${model}`);
            const ai = new GoogleGenAI({ apiKey: cleanKey });
            const response = await ai.models.generateContent({
                model: model,
                contents: { parts: contentParts },
                config: config
            });
            if (response && response.candidates && response.candidates.length > 0) {
                return response;
            }
        } catch (error: any) {
            console.warn(`Gemini model ${model} failed:`, error?.message || error);
            lastError = error;
            // Always try next model
            continue;
        }
    }
    throw lastError || new Error("All Gemini models failed to generate content.");
}

async function callGlmBrain(glmApiKey: string, nvidiaModel: string, brainPrompt: string): Promise<string> {
    const cleanKey = sanitizeKey(glmApiKey);
    if (!cleanKey) {
        throw new Error("Nvidia API key is missing");
    }

    const res = await fetch("/api/glm-chat", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            apiKey: cleanKey,
            model: nvidiaModel,
            prompt: brainPrompt
        })
    });

    if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Nvidia API Proxy Failed");
    }
    const data = await res.json();
    if (!data.choices || !data.choices[0]) {
        throw new Error("Invalid response format from Nvidia proxy");
    }
    return data.choices[0].message.content;
}

async function generateCloudflareImage(prompt: string, accountId: string, apiToken: string, imageBase64?: string): Promise<string> {
    const cleanAcc = sanitizeKey(accountId);
    const cleanTok = sanitizeKey(apiToken);

    const payload: any = { prompt, accountId: cleanAcc, apiToken: cleanTok };
    if (imageBase64) {
        payload.imageBase64 = imageBase64;
    }
    
    const response = await fetch('/api/generate-image', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to generate image via Cloudflare');
    }

    const data = await response.json();
    return data.image; // base64 string
}

function cleanJson(jsonStr: string): string {
    if (!jsonStr) return "{}";
    let clean = jsonStr.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
    const startIndex = clean.indexOf('{');
    const endIndex = clean.lastIndexOf('}');
    if (startIndex !== -1 && endIndex !== -1 && endIndex >= startIndex) {
        return clean.substring(startIndex, endIndex + 1);
    }
    return clean;
}

export interface LogEntry { step: string; model: string; status: 'running' | 'done' | 'error'; time: string; }

export const generateFlashcardContent = async (
  prompt: string,
  mode: FlashcardType,
  imageData?: { mimeType: string; base64: string } | null,
  motivationHistory?: string[],
  apiKey?: string,
  glmApiKey?: string,
  nvidiaModel?: string,
  cfAccountId?: string,
  cfApiToken?: string,
  onProgress?: (log: LogEntry) => void,
  brainLevel?: BrainLevel,
): Promise<FlashcardContent> => {
  const addLog = (step: string, model: string, status: 'running' | 'done' | 'error') => {
      if (onProgress) {
          onProgress({ step, model, status, time: new Date().toLocaleTimeString() });
      }
  };

  try {
    // 1. Resolve & Sanitize API Keys
    const settingsSnapshot = getProviderSettings();
    const cleanApiKey = sanitizeKey(apiKey) || sanitizeKey(import.meta.env.VITE_GEMINI_API_KEY);
    const cleanGlmKey = sanitizeKey(glmApiKey) || sanitizeKey(import.meta.env.VITE_GLM_API_KEY);
    const selectedNvidiaModel = /^[A-Za-z0-9._/-]{3,128}$/.test((nvidiaModel || '').trim())
      ? (nvidiaModel || '').trim()
      : DEFAULT_NVIDIA_MODEL;
    const cleanCfAccId = sanitizeKey(cfAccountId);
    const cleanCfToken = sanitizeKey(cfApiToken);

    const effectiveSettings = {
      ...settingsSnapshot,
      geminiApiKey: cleanApiKey || settingsSnapshot.geminiApiKey,
      glmApiKey: cleanGlmKey || settingsSnapshot.glmApiKey,
      nvidiaModel: selectedNvidiaModel,
    };
    const plan = resolveGenerationPlan(effectiveSettings);
    const primaryProvider = plan.generator || resolveProviderCredential('gemini', effectiveSettings) || resolveProviderCredential('nvidia', effectiveSettings);
    const reviewerProvider = plan.reviewer || primaryProvider;

    if (!cleanApiKey && !primaryProvider) {
        throw new Error("Configure at least one AI provider API key in Settings first.");
    }

    const finalPrompt = prompt || (imageData ? "Please analyze this image." : "");
    const sysPrompt = SYSTEM_PROMPTS[mode] || "Output valid JSON.";
    const activeBrainLevel = normalizeBrainLevel(brainLevel || getBrainLevel());
    const genTemp = normalizedTemperatureFor(activeBrainLevel, false);

    // ==========================================
    // MODE 12: IMAGE REMASTER
    // Flow: Gemini Vision -> Cloudflare FLUX.2
    // ==========================================
    if (mode === 'image_enhance') {
        if (!cleanApiKey) throw new Error("Gemini API key is required for Image Remaster vision analysis.");
        if (!cleanCfAccId || !cleanCfToken) throw new Error("Cloudflare Account ID & API Token are required for Image Remaster.");
        if (!imageData) throw new Error("Image Remaster requires an input image.");
        
        const analyzeParts = [
            { text: `Analyze this image in detail. What text is present? What objects? The user wants to enhance or recreate it with this prompt: "${finalPrompt}". Create a highly detailed English prompt for an image generator to recreate this image cleanly, maintaining all text and layout but improving quality.` },
            { inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } }
        ];
        addLog("Analyzing Image", "Gemini Vision", "running");
        const analysisRes = await generateWithFallback(cleanApiKey, analyzeParts, {}, false);
        addLog("Analyzing Image", "Gemini Vision", "done");
        let cfPrompt = analysisRes.candidates?.[0]?.content?.parts?.[0]?.text || finalPrompt;
        
        addLog("Remastering Image", "Cloudflare FLUX.2", "running");
        const generatedImageBase64 = await generateCloudflareImage(cfPrompt, cleanCfAccId, cleanCfToken, imageData.base64);
        addLog("Remastering Image", "Cloudflare FLUX.2", "done");
        return { type: 'image_enhance', description: "Image Remastered", image: generatedImageBase64 } as FlashcardContent;
    }

    // ==========================================
    // PHASE 1: NORMALIZATION & OCR
    // ==========================================
    let normalizedInput = finalPrompt;
    let extractedText = "";
    if (imageData) {
        if (!cleanApiKey) throw new Error("Gemini API key is required to read attached images.");
        const ocrParts = [
            { text: `Extract all text from this image exactly as written. Clean up any noisy text. If it's a question, extract the question and all options clearly. Also briefly describe any important visual context. User prompt: ${finalPrompt}` },
            { inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } }
        ];
        addLog("Extracting Text (OCR)", "Gemini Vision", "running");
        const ocrRes = await generateWithFallback(cleanApiKey, ocrParts, {}, false);
        addLog("Extracting Text (OCR)", "Gemini Vision", "done");
        extractedText = ocrRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
        normalizedInput = `User Prompt: ${finalPrompt}\nExtracted Image Content: ${extractedText}`;
    } else if (mode === 'motivation') {
        let historyConstraint = "";
        if (motivationHistory && motivationHistory.length > 0) {
            historyConstraint = `\n\nIMPORTANT: Do NOT generate any quotes similar to these past quotes: ${motivationHistory.join(' | ')}`;
        }
        if (primaryProvider) {
            addLog("Normalizing Input", primaryProvider.label, "running");
            normalizedInput = await callTextProvider(primaryProvider, `Extract or craft a fresh Korean motivational theme.\n\nInput: ${finalPrompt}${historyConstraint}`, { temperature: genTemp });
            addLog("Normalizing Input", primaryProvider.label, "done");
        }
    } else {
        // Save 1 full LLM call for already-clean text or pre-sliced Database Source context
        normalizedInput = finalPrompt.trim();
    }

    // ==========================================
    // MODE 11: VISUAL WORD QUIZ
    // ==========================================
    if (mode === 'quiz_word') {
        const activeText = primaryProvider || resolveProviderCredential('gemini', effectiveSettings);
        if (!activeText) throw new Error("Configure an AI provider API key in Settings first.");
        addLog("Extracting Target Word", activeText.label, "running");
        const targetWord = (await callTextProvider(activeText, `Identify the target Korean word from this input. Output ONLY the word itself (e.g. 사과).\n\nInput: ${normalizedInput}`)).trim();
        addLog("Extracting Target Word", activeText.label, "done");

        addLog("Writing Image Prompt", activeText.label, "running");
        const cfPrompt = (await callTextProvider(activeText, `Write a short English prompt for an AI image generator to illustrate the word "${targetWord}". Make it simple, vector style, white background.`)).trim() || targetWord;
        addLog("Writing Image Prompt", activeText.label, "done");

        const brainPrompt = `Generate a vocabulary quiz for the Korean word "${targetWord}".\n\nStrictly follow this JSON format:\n${sysPrompt}`;
        addLog("Generating Quiz", activeText.label, "running");
        let quizJsonStr = "";
        try {
            quizJsonStr = await callTextProvider(activeText, brainPrompt, { jsonMode: true });
            addLog("Generating Quiz", activeText.label, "done");
        } catch (e) {
            if (cleanApiKey && activeText.provider !== 'gemini') {
                addLog("Generating Quiz", "Gemini (Fallback)", "running");
                const fbRes = await generateWithFallback(cleanApiKey, [{text: brainPrompt}], { responseMimeType: "application/json" }, false);
                addLog("Generating Quiz", "Gemini (Fallback)", "done");
                quizJsonStr = fbRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
            } else {
                throw e;
            }
        }

        const quizData = JSON.parse(cleanJson(quizJsonStr));
        
        let finalImage;
        if (cleanCfAccId && cleanCfToken) {
            try {
                addLog("Drawing Quiz Image", "Cloudflare FLUX.2", "running");
                finalImage = await generateCloudflareImage(cfPrompt, cleanCfAccId, cleanCfToken);
                addLog("Drawing Quiz Image", "Cloudflare FLUX.2", "done");
            } catch (err:any) {
                quizData.image_error = err.message;
            }
        }
        
        quizData.type = 'quiz_word';
        quizData.image = finalImage;
        return quizData as FlashcardContent;
    }

    // ==========================================
    // PHASE 2 & 3: GENERATOR & QA REVIEW
    // (For all other modes: vocab, grammar, reading, line, etc.)
    // ==========================================
    let reasoningJson = "";
    const isUnifiedExamMode = mode === 'blank' || mode === 'reading';
    const brainPrompt = isUnifiedExamMode
      ? buildUnifiedSinglePrompt({
          skill: mode,
          difficulty: activeBrainLevel,
          contextText: normalizedInput,
          cardFitContract: CARD_FIT_CONTRACT,
          formatSpec: sysPrompt,
        })
      : `${STATIC_EXAM_SYSTEM_PREFIX}\n\n${CARD_FIT_CONTRACT}\n\nDifficulty Level: ${activeBrainLevel.toUpperCase()}\n\nInput:\n${normalizedInput}\n\nRequired Format:\n${sysPrompt}\n\nOutput strictly valid JSON.`;
    
    // Simple Line optimization
    let skipGlm = false;
    if (mode === 'simple_line' && !cleanGlmKey) skipGlm = true;

    if (effectiveSettings.activeProvider !== 'auto' && primaryProvider) {
        addLog("Brainstorming Content", primaryProvider.label, "running");
        try {
            reasoningJson = await callTextProvider(primaryProvider, brainPrompt, { systemPrompt: STATIC_EXAM_SYSTEM_PREFIX, jsonMode: true, temperature: genTemp });
            addLog("Brainstorming Content", primaryProvider.label, "done");
        } catch (e) {
            if (cleanApiKey && primaryProvider.provider !== 'gemini') {
                addLog("Brainstorming Content", "Gemini (Fallback)", "running");
                const brainRes = await generateWithFallback(cleanApiKey, [{ text: brainPrompt }], { responseMimeType: "application/json", temperature: genTemp }, false);
                reasoningJson = brainRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
                addLog("Brainstorming Content", "Gemini (Fallback)", "done");
            } else {
                throw e;
            }
        }
    } else if (cleanGlmKey && !skipGlm) {
        try {
            addLog("Brainstorming Content", `NVIDIA ${selectedNvidiaModel}`, "running");
            reasoningJson = await callGlmBrain(cleanGlmKey, selectedNvidiaModel, brainPrompt);
            addLog("Brainstorming Content", `NVIDIA ${selectedNvidiaModel}`, "done");
        } catch (e) {
            console.warn("Nvidia API failed, falling back to Gemini for Brain:", e);
            const brainParts = [{ text: brainPrompt }];
            addLog("Brainstorming Content", "Gemini (Fallback)", "running");
            const brainRes = await generateWithFallback(cleanApiKey, brainParts, { responseMimeType: "application/json", temperature: genTemp }, false);
            reasoningJson = brainRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
            addLog("Brainstorming Content", "Gemini (Fallback)", "done");
        }
    } else if (cleanApiKey) {
        // Fallback to Gemini if GLM key is missing
        const brainParts = [{ text: brainPrompt }];
        addLog("Brainstorming Content", "Gemini", "running");
        const brainRes = await generateWithFallback(cleanApiKey, brainParts, { responseMimeType: "application/json", temperature: genTemp }, false);
        reasoningJson = brainRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
        addLog("Brainstorming Content", "Gemini", "done");
    } else if (primaryProvider) {
        addLog("Brainstorming Content", primaryProvider.label, "running");
        reasoningJson = await callTextProvider(primaryProvider, brainPrompt, { systemPrompt: STATIC_EXAM_SYSTEM_PREFIX, jsonMode: true, temperature: genTemp });
        addLog("Brainstorming Content", primaryProvider.label, "done");
    }

    // Final Review (Conflict Resolution & Polish)
    const reviewPrompt = isUnifiedExamMode
      ? `Check this EPS-TOPIK ${mode} item against the input context (Difficulty: ${activeBrainLevel.toUpperCase()}). Verify Korean accuracy, single unambiguous answer, 3 plausible distractors, "--------" blank (if blank), and a concise 1-sentence Myanmar summary in explanation_mm (<= 140 chars).\n${CARD_FIT_CONTRACT}\nContext:\n${normalizedInput}\nCandidate JSON:\n${reasoningJson}\nReturn ONLY the corrected JSON.`
      : `You are a strict TOPIK judge and professional Burmese translator.
A Korean tutor generated the following JSON output based on the user's input.
Your tasks:
1. Cross-check for accuracy against the original input.
2. Review and fix any Korean spelling or awkward phrasing.
3. Review and fix Myanmar (Burmese) phrasing to ensure it is natural, clear, and perfectly spelled.
4. Ensure the JSON structure exactly matches the required format.
5. If there is a conflict or obvious error in the generated logic, reconcile it using the original input context.
6. Enforce this output-size policy:\n${CARD_FIT_CONTRACT}

Original Input:
${normalizedInput}

Generated JSON (to be reviewed):
${reasoningJson}

Required Format:
${sysPrompt}

Output ONLY the final, corrected JSON.`;

    let finalJsonStr = reasoningJson;
    const qaTarget = effectiveSettings.activeProvider === 'auto' && cleanApiKey
      ? resolveProviderCredential('gemini', effectiveSettings)
      : (reviewerProvider || resolveProviderCredential('gemini', effectiveSettings));
    if (qaTarget) {
      addLog("Finalizing & Reviewing", qaTarget.label, "running");
      finalJsonStr = await callTextProvider(qaTarget, reviewPrompt, { jsonMode: true, temperature: 0.1 });
      addLog("Finalizing & Reviewing", qaTarget.label, "done");
    }

    finalJsonStr = cleanJson(finalJsonStr);
    let jsonResponse;
    try {
      jsonResponse = JSON.parse(cleanJson(finalJsonStr));
    } catch (e) {
      console.error("JSON Parse Error:", finalJsonStr);
      throw new Error("Failed to parse final model response. Output was not valid JSON.");
    }
    
    if (!jsonResponse.type) {
        jsonResponse.type = mode;
    }

    if (isUnifiedExamMode) {
      const codeCheck = validateExamQuestionCode(jsonResponse, undefined, activeBrainLevel);
      if (!codeCheck.ok && (qaTarget || primaryProvider)) {
        const repairTarget = qaTarget || primaryProvider!;
        addLog("Auto-Repairing Format", repairTarget.label, "running");
        const repairedRaw = await callTextProvider(repairTarget, buildAutoRepairPrompt(JSON.stringify(jsonResponse), codeCheck.issues), { jsonMode: true, temperature: 0.1 });
        addLog("Auto-Repairing Format", repairTarget.label, "done");
        try {
          const parsedRepair = JSON.parse(cleanJson(repairedRaw));
          if (parsedRepair && typeof parsedRepair === 'object') {
            jsonResponse = parsedRepair;
          }
        } catch {}
        const rechecked = validateExamQuestionCode(jsonResponse, undefined, activeBrainLevel);
        if (rechecked.ok && rechecked.normalized) {
          jsonResponse = { ...jsonResponse, ...rechecked.normalized };
        }
      } else if (codeCheck.ok && codeCheck.normalized) {
        jsonResponse = { ...jsonResponse, ...codeCheck.normalized };
      }
    }

    if (Array.isArray(jsonResponse?.options) && jsonResponse.options.length === 4 && !isUnifiedExamMode) {
      jsonResponse = shuffleQuestionOptions(jsonResponse);
    }
    
    // Attach original image if Traditional mode
    if (imageData && mode === 'traditional') {
       jsonResponse.image = imageData.base64;
    }

    return assertValidGeneratedContent(jsonResponse as FlashcardContent);

  } catch (error: any) {
    console.warn("API Error:", error);
    let errMsg = "Failed to generate content.";
    if (error && typeof error === 'object' && error.isTrusted === true) {
        errMsg = "Network Error: The request timed out or was blocked.";
    } else if (error instanceof Error) {
        errMsg = error.message;
    } else if (typeof error === 'string') {
        errMsg = error;
    }
    throw new Error(errMsg);
  }
};

