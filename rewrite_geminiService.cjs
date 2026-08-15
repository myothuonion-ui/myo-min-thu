const fs = require('fs');
const originalCode = fs.readFileSync('services/geminiService.ts', 'utf8');

// I will write a completely new version of geminiService.ts that preserves 
// the FlashcardType imports, PROMPT definitions, and generateFlashcardContent signature, 
// but replaces the internal logic.

const newCode = `import { GoogleGenAI } from '@google/genai';
import { FlashcardContent, FlashcardType } from '../types';

const TEXT_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
const IMAGE_GEN_MODELS = ['gemini-2.5-pro', 'gemini-2.0-pro-exp-02-05', 'gemini-1.5-pro'];

const SYSTEM_PROMPTS: Record<string, string> = {
  vocab: \`You are an expert Korean language teacher.
Create a vocabulary card.
Format:
{
  "type": "vocab",
  "korean_word": "Korean word",
  "pronunciation": "Pronunciation in Korean (e.g. [발음])",
  "meaning_mm": "Direct Myanmar meaning",
  "example_kr": "Natural Korean example sentence",
  "example_mm": "Myanmar translation of the example",
  "tip": "Optional usage note or context"
}\`,
  grammar: \`You are an expert Korean language teacher.
Create a grammar card.
Format:
{
  "type": "grammar",
  "pattern": "Grammar pattern (e.g., -아/어서)",
  "meaning_mm": "Myanmar meaning",
  "usage_mm": "Usage rules in Myanmar",
  "structure": "Structure (e.g., V + 아/어서)",
  "examples": [
    { "kr": "Korean example 1", "mm": "Myanmar translation 1" },
    { "kr": "Korean example 2", "mm": "Myanmar translation 2" }
  ]
}\`,
  blank: \`You are an EPS-TOPIK Question Generator.
Create a fill-in-the-blank question.
Format:
{
  "type": "blank",
  "title": "빈칸에 들어갈 가장 알맞은 것을 고르십시오.",
  "question_text": "The sentence with a blank (e.g., ____).",
  "options": [
    { "id": 1, "text": "Option 1" },
    { "id": 2, "text": "Option 2" },
    { "id": 3, "text": "Option 3" },
    { "id": 4, "text": "Option 4" }
  ],
  "correct_answer": "The correct option text",
  "explanation_mm": "Explanation in Myanmar of why this is correct."
}\`,
  reading: \`You are an EPS-TOPIK Question Generator.
Create a reading comprehension question based on the passage.
Format:
{
  "type": "reading",
  "title": "다음 글을 읽고 물음에 답하십시오.",
  "passage": "The reading passage in Korean.",
  "question_text": "The specific question about the passage.",
  "options": [
    { "id": 1, "text": "Option 1" },
    { "id": 2, "text": "Option 2" },
    { "id": 3, "text": "Option 3" },
    { "id": 4, "text": "Option 4" }
  ],
  "correct_answer": "The correct option text",
  "explanation_mm": "Explanation in Myanmar."
}\`,
  line: \`You are a TOPIK Tutor.
Analyze the provided sentence or paragraph and explain it line by line.
Format:
{
  "type": "line",
  "title": "Line Analysis",
  "question_text": "The sentence.",
  "explanation_mm": "Detailed Myanmar explanation of the sentence structure and meaning."
}\`,
  simple_line: \`You are a Translator.
Translate the text simply and clearly.
Format:
{
  "type": "simple_line",
  "title": "Translation",
  "question_text": "The Korean text",
  "explanation_mm": "Simple Myanmar translation."
}\`,
  multi_meaning: \`You are a Vocabulary Expert.
Explain a word that has multiple meanings.
Format:
{
  "type": "multi_meaning",
  "title": "Multi-Meaning Word",
  "word_list": [
    { "korean": "Meaning 1 in context", "myanmar": "Myanmar translation" },
    { "korean": "Meaning 2 in context", "myanmar": "Myanmar translation" }
  ]
}\`,
  motivation: \`You are a Motivation Coach.
Provide an inspiring Korean quote.
Format:
{
  "type": "motivation",
  "korean_quote": "Korean Quote",
  "vocab_list": [
     { "word": "Word", "meaning": "Meaning" }
  ],
  "author": "Author",
  "background_theme": "sky"
}\`,
  explanation: \`You are a TOPIK Tutor.
Explain the answer to a question.
Format:
{
  "type": "explanation",
  "question_title": "Question Summary",
  "correct_answer": "The correct option",
  "why_correct_mm": "Detailed explanation in Myanmar",
  "why_wrong_mm": "Why other options are wrong",
  "key_vocab": [
    { "word": "Word", "meaning": "Meaning" }
  ]
}\`,
  traditional: \`You are a Korean Cultural Expert.
Explain a Korean tradition.
Format:
{
  "type": "traditional",
  "title": "Title (Korean)",
  "title_meaning_mm": "Title Meaning (Myanmar)",
  "korean_passage": "The description in Korean",
  "vocab_list": [
     { "word": "Korean Word", "meaning": "Myanmar Meaning" }
  ]
}\`,
  explain_line: \`You are a TOPIK Question Analyst.
Explain the underlined part or specific part of a question.
Format:
{
  "type": "explain_line",
  "question_text": "The main question sentence",
  "target_word": "Target word",
  "correct_synonym": "The correct answer",
  "meaning_comparison_mm": "Myanmar explanation",
  "context_mm": "Context in Myanmar",
  "other_options_analysis": [
    { "option": "Option 1", "why_wrong_mm": "Why wrong" }
  ]
}\`,
  grammar_comparison: \`You are a Grammar Expert.
Compare two grammar points.
Format:
{
  "type": "grammar_comparison",
  "grammar1": "G1",
  "grammar2": "G2",
  "title": "G1 vs G2",
  "comparison_table": [
    { "feature": "Feature", "g1": "...", "g2": "..." }
  ],
  "key_differences": [
    "Difference 1"
  ],
  "examples": [
    { "korean": "Sentence", "myanmar": "Translation", "type": "correct", "note": "..." }
  ]
}\`,
  quiz_word: \`You are a Korean Vocabulary Quiz Generator.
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
}\`,
  image_enhance: \`\`
};

async function generateWithFallback(apiKey: string, contentParts: any[], config: any, isImageGen: boolean) {
    const models = isImageGen ? IMAGE_GEN_MODELS : TEXT_MODELS;
    let lastError = null;
    for (const model of models) {
        try {
            console.log(\`Trying Gemini model: \${model}\`);
            const ai = new GoogleGenAI({ apiKey });
            const response = await ai.models.generateContent({
                model: model,
                contents: { parts: contentParts },
                config: config
            });
            return response;
        } catch (error: any) {
            console.warn(\`Gemini model \${model} failed:\`, error.message);
            lastError = error;
            if (error.message && (error.message.includes("429") || error.message.includes("quota"))) {
                continue; 
            }
        }
    }
    throw lastError;
}

async function callGlmBrain(glmApiKey: string, brainPrompt: string): Promise<string> {
    const endpoint = "https://open.bigmodel.cn/api/paas/v4/chat/completions";
    const res = await fetch(endpoint, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": \`Bearer \${glmApiKey}\`
        },
        body: JSON.stringify({
            model: "glm-4",
            messages: [{ role: "user", content: brainPrompt }]
        })
    });
    if (!res.ok) {
        const txt = await res.text();
        throw new Error("GLM API Failed: " + res.status + " " + txt);
    }
    const data = await res.json();
    return data.choices[0].message.content;
}

async function generateCloudflareImage(prompt: string, accountId: string, apiToken: string, imageBase64?: string): Promise<string> {
    const payload: any = { prompt, accountId, apiToken };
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

function cleanJson(jsonStr: string) {
    let clean = jsonStr.trim().replace(/^\\s*\`\`\`json/i, '').replace(/^\`\`\`/g, '').replace(/\`\`\`\\s*$/g, '');
    const startIndex = clean.indexOf('{');
    const endIndex = clean.lastIndexOf('}');
    if (startIndex !== -1 && endIndex !== -1) {
        return clean.substring(startIndex, endIndex + 1);
    }
    return clean;
}

export const generateFlashcardContent = async (
  apiKey: string,
  prompt: string,
  mode: FlashcardType,
  imageData?: { mimeType: string; base64: string } | null,
  glmApiKey?: string,
  cfAccountId?: string,
  cfApiToken?: string
): Promise<FlashcardContent> => {
  try {
    const finalPrompt = prompt || (imageData ? "Please analyze this image." : "");
    const actualGlmKey = (glmApiKey || "").trim() || import.meta.env.VITE_GLM_API_KEY;
    const sysPrompt = SYSTEM_PROMPTS[mode] || "Output valid JSON.";

    // ==========================================
    // MODE 12: IMAGE REMASTER
    // Flow: Gemini Vision -> Cloudflare FLUX.2
    // ==========================================
    if (mode === 'image_enhance') {
        if (!cfAccountId || !cfApiToken) throw new Error("Cloudflare credentials required for Remaster.");
        if (!imageData) throw new Error("Image Remaster requires an input image.");
        
        const analyzeParts = [
            { text: \`Analyze this image in detail. What text is present? What objects? The user wants to enhance or recreate it with this prompt: "\${finalPrompt}". Create a highly detailed English prompt for an image generator to recreate this image cleanly, maintaining all text and layout but improving quality.\` },
            { inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } }
        ];
        const analysisRes = await generateWithFallback(apiKey, analyzeParts, {}, false);
        let cfPrompt = analysisRes.candidates?.[0]?.content?.parts?.[0]?.text || finalPrompt;
        
        const generatedImageBase64 = await generateCloudflareImage(cfPrompt, cfAccountId, cfApiToken, imageData.base64);
        return { type: 'image_enhance', description: "Image Remastered", image: generatedImageBase64 } as FlashcardContent;
    }

    // ==========================================
    // PHASE 1: GEMINI NORMALIZATION & OCR
    // ==========================================
    let normalizedInput = finalPrompt;
    let extractedText = "";
    if (imageData) {
        const ocrParts = [
            { text: \`Extract all text from this image exactly as written. Clean up any noisy text. If it's a question, extract the question and all options clearly. Also briefly describe any important visual context. User prompt: \${finalPrompt}\` },
            { inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } }
        ];
        const ocrRes = await generateWithFallback(apiKey, ocrParts, {}, false);
        extractedText = ocrRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
        normalizedInput = \`User Prompt: \${finalPrompt}\\nExtracted Image Content: \${extractedText}\`;
    } else {
        const normParts = [
            { text: \`Clean up and normalize the following input. If it contains noisy text, fix it. Extract the core meaning or question. Output only the normalized text.\\n\\nInput: \${finalPrompt}\` }
        ];
        const normRes = await generateWithFallback(apiKey, normParts, {}, false);
        normalizedInput = normRes.candidates?.[0]?.content?.parts?.[0]?.text || finalPrompt;
    }

    // ==========================================
    // MODE 11: VISUAL WORD QUIZ
    // Flow: Gemini (extract) -> GLM-5.2 (quiz) -> Cloudflare FLUX.2 (image)
    // ==========================================
    if (mode === 'quiz_word') {
        const targetWordParts = [
            { text: \`Identify the target Korean word from this input. Output ONLY the word itself (e.g. 사과).\\n\\nInput: \${normalizedInput}\` }
        ];
        const targetRes = await generateWithFallback(apiKey, targetWordParts, {}, false);
        const targetWord = (targetRes.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();

        // CF Image Prompt
        const imgPromptParts = [
            { text: \`Write a short English prompt for an AI image generator to illustrate the word "\${targetWord}". Make it simple, vector style, white background.\` }
        ];
        const imgPromptRes = await generateWithFallback(apiKey, imgPromptParts, {}, false);
        const cfPrompt = (imgPromptRes.candidates?.[0]?.content?.parts?.[0]?.text || targetWord).trim();

        // GLM Quiz content
        let quizJsonStr = "";
        if (actualGlmKey) {
            const brainPrompt = \`Generate a vocabulary quiz for the Korean word "\${targetWord}".\\n\\nStrictly follow this JSON format:\\n\${sysPrompt}\`;
            try {
                quizJsonStr = await callGlmBrain(actualGlmKey, brainPrompt);
            } catch(e) {
                console.warn("GLM-5.2 failed for quiz_word, fallback to Gemini:", e);
                const fbRes = await generateWithFallback(apiKey, [{text: brainPrompt}], { responseMimeType: "application/json" }, false);
                quizJsonStr = fbRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
            }
        } else {
            const fbRes = await generateWithFallback(apiKey, [{text: \`Generate a vocabulary quiz for the Korean word "\${targetWord}".\\n\\nStrictly follow this JSON format:\\n\${sysPrompt}\`}], { responseMimeType: "application/json" }, false);
            quizJsonStr = fbRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
        }

        const quizData = JSON.parse(cleanJson(quizJsonStr));
        
        let finalImage;
        if (cfAccountId && cfApiToken) {
            try {
                finalImage = await generateCloudflareImage(cfPrompt, cfAccountId, cfApiToken);
            } catch (err:any) {
                quizData.image_error = err.message;
            }
        }
        
        quizData.type = 'quiz_word';
        quizData.image = finalImage;
        return quizData as FlashcardContent;
    }

    // ==========================================
    // PHASE 2 & 3: GLM REASONING & GEMINI FINAL REVIEW
    // (For all other modes: vocab, grammar, reading, line, etc.)
    // ==========================================
    let reasoningJson = "";
    const brainPrompt = \`You are an expert Korean language teacher. Analyze the following input and generate the requested educational content.\\n\\nInput:\\n\${normalizedInput}\\n\\nRequired Format:\\n\${sysPrompt}\\n\\nOutput strictly valid JSON.\`;
    
    // Simple Line optimization
    let skipGlm = false;
    if (mode === 'simple_line' && !actualGlmKey) skipGlm = true;

    if (actualGlmKey && !skipGlm) {
        try {
            reasoningJson = await callGlmBrain(actualGlmKey, brainPrompt);
        } catch (e) {
            console.warn("GLM-5.2 failed, falling back to Gemini for Brain:", e);
            const brainParts = [{ text: brainPrompt }];
            const brainRes = await generateWithFallback(apiKey, brainParts, { responseMimeType: "application/json" }, false);
            reasoningJson = brainRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
        }
    } else {
        // Fallback to Gemini if GLM key is missing
        const brainParts = [{ text: brainPrompt }];
        const brainRes = await generateWithFallback(apiKey, brainParts, { responseMimeType: "application/json" }, false);
        reasoningJson = brainRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
    }

    // Final Review (Conflict Resolution & Polish) by Gemini
    const reviewPrompt = \`You are a strict TOPIK judge and professional Burmese translator.
A Korean tutor (GLM) generated the following JSON output based on the user's input.
Your tasks:
1. Cross-check for accuracy against the original input.
2. Review and fix any Korean spelling or awkward phrasing.
3. Review and fix Myanmar (Burmese) phrasing to ensure it is natural, clear, and perfectly spelled.
4. Ensure the JSON structure exactly matches the required format.
5. If there is a conflict or obvious error in the generated logic, reconcile it using the original input context.

Original Input:
\${normalizedInput}

Generated JSON (to be reviewed):
\${reasoningJson}

Required Format:
\${sysPrompt}

Output ONLY the final, corrected JSON.\`;

    const reviewParts = [{ text: reviewPrompt }];
    const reviewRes = await generateWithFallback(apiKey, reviewParts, { responseMimeType: "application/json" }, false);
    let finalJsonStr = reviewRes.candidates?.[0]?.content?.parts?.[0]?.text || reasoningJson;

    finalJsonStr = cleanJson(finalJsonStr);
    let jsonResponse;
    try {
      jsonResponse = JSON.parse(finalJsonStr);
    } catch (e) {
      console.error("JSON Parse Error:", finalJsonStr);
      throw new Error("Failed to parse final model response. Output was not valid JSON.");
    }
    
    if (!jsonResponse.type) {
        jsonResponse.type = mode;
    }
    
    // Attach original image if Traditional mode
    if (imageData && mode === 'traditional') {
       jsonResponse.image = imageData.base64;
    }

    return jsonResponse as FlashcardContent;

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
`
fs.writeFileSync('services/geminiService.ts', newCode);
console.log('Successfully updated geminiService.ts with new AI routing pipeline.');
