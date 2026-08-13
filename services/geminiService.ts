
import { GoogleGenAI } from "@google/genai";
import { FlashcardContent } from "../types";

// --- MODEL CONFIGURATION ---
// We define priority lists. If the first fails, we try the next.
// Expanded list to handle Quota Exceeded (429) errors more robustly.
const TEXT_MODELS = [
    'gemini-3-flash-preview',  // Primary: Newest Flash
    'gemini-3-pro-preview',    // Fallback 1: High Intelligence
    'gemini-2.0-flash-exp',    // Fallback 2: Experimental (Often has separate quota)
    'gemini-flash-latest'      // Fallback 3: Legacy Stable 1.5 Flash
];

const IMAGE_GEN_MODELS = [
    'gemini-2.5-flash-image',       // Primary: Optimized for speed/cost
    'gemini-3-pro-image-preview'    // Fallback: High quality
];

const SYSTEM_INSTRUCTIONS = {
  vocab: `
You are a Korean Language Teacher helper for Myanmar students.
Explain ONLY in Myanmar.
Output strictly valid JSON.
Format:
{
  "type": "vocab",
  "korean_word": "Korean Word",
  "pronunciation": "Pronunciation",
  "meaning_mm": "Meaning in Myanmar",
  "example_kr": "Korean Example Sentence",
  "example_mm": "Myanmar Translation",
  "tip": "Optional tip in Myanmar"
}
`,
  grammar: `
You are an expert Korean Language Teacher for Myanmar students.
Explain in natural, easy-to-understand Myanmar language (Burmese).
Output strictly valid JSON.

IMPORTANT INSTRUCTIONS:
1. "meaning_mm":
   - **STRICTLY DIRECT TRANSLATION ONLY**.
   - **DO NOT** provide definitions or descriptions like "Topic marker" or "Subject particle".
   - Example: If pattern is "은/는", output "ကတော့". Do NOT output "ခေါင်းစဉ်တပ်သည့်စကားလုံး".
   - Example: If pattern is "고 싶다", output "ချင်သည်".
   - **STRICTLY NO English text**.

2. "usage_mm": 
   - **GOAL**: Explanation must be **SHORT, CONCISE, and HIT THE POINT** (like a quick chat reply).
   - **STRICT PROHIBITIONS**:
     - **NO** formal intros like "ဤသဒ္ဒါပုံစံသည်..." or "ဤ grammar ပုံစံသည်..." (This grammar pattern is...).
     - **NO** filler words.
     - **NO** complicated linguistic terms.
   - **CONTENT**:
     1. **Meaning/Function**: Explain what it does directly. (e.g. "To express polite form", "To connect two actions").
     2. **Connection Rule**: Explain connection with Noun/Verb and Patchim rules simply.
        - Use simple terms: "အသတ်ပါလျှင်...", "အသတ်မပါလျှင်...".
   - **TONE**: Natural, "Teacher explaining to student in a chat".
   - **LENGTH**: **STRICTLY 2-3 Sentences**. Keep it very short.
   - **EXAMPLE STYLE**: "N + 입니다/입니까? သည် N ကို ယဉ်ကျေးသောပုံစံဖြင့် ပြောဆိုရာတွင် သုံးသည်။ ပြောသည့်အခါ '입니다' ကိုသုံးပြီး၊ မေးသည့်အခါ '입니까?' ကို သုံးရမည်။ N နောက်တွင် တိုက်ရိုက်ကပ်သုံးပါ။"

3. "examples": 
   - Create 3 distinct, helpful examples.
   - Korean sentences should be clear and natural.
   - Myanmar translations should be simple and direct.

Format:
{
  "type": "grammar",
  "pattern": "Grammar Pattern",
  "meaning_mm": "Meaning in Myanmar (No English)",
  "usage_mm": "Short, direct, chat-style explanation (Max 3 sentences)",
  "structure": "Structure Formula (e.g. V + 고 싶다)",
  "examples": [
    { "kr": "Korean Sentence", "mm": "Myanmar Translation" }
  ]
}
`,
  question_base: `
You are a TOPIK Exam expert.
Create a multiple choice question based on the input text or image.
Output strictly valid JSON.
Format:
{
  "type": "question", 
  "title": "Instruction text",
  "passage": "Only for long reading texts",
  "question_text": "Question or sentence with blank",
  "options": [
    { "id": 1, "text": "option 1" },
    { "id": 2, "text": "option 2" },
    { "id": 3, "text": "option 3" },
    { "id": 4, "text": "option 4" }
  ],
  "correct_answer": "correct answer text",
  "explanation_mm": "explanation in myanmar"
}
`,
  multi_meaning: `
You are a Vocabulary List Generator for Myanmar students.
The user will provide either a list of words, a topic, OR an image containing vocabulary.
Your task is to extract or generate words and provide their Myanmar meanings.

**INSTRUCTIONS:**
1. **Title:** Generate a short, relevant title (e.g. "Food Vocabulary", "Page 12 Words", "Verb List").
2. **Word List:** Extract ALL valid Korean words found in the input. 
   - If the input is a list (e.g. "apple, banana"), translate them.
   - If the input is an image, extract the vocabulary words shown.
   - **Limit:** If there are more than 30 words, select the 30 most important ones.
3. **Format:**
   - Korean Word
   - Myanmar Meaning (Direct & Clear). **STRICTLY NO ENGLISH**. Do not include English definitions in parentheses.

Output strictly valid JSON.
Format:
{
  "type": "multi_meaning",
  "title": "Topic or List Title",
  "word_list": [
    { "korean": "Word1", "myanmar": "Meaning1" },
    { "korean": "Word2", "myanmar": "Meaning2" }
  ]
}
`,
  motivation: `
You are a wise mentor for Myanmar students.
Generate a short, powerful, inspiring quote in Korean.

**INSTRUCTIONS:**
1. **Quote:** Generate a short, impactful Korean quote.
2. **Vocab Breakdown:** Select 3 key words or short phrases from the quote.
3. **Meaning:** Provide the **Myanmar meaning** for each.
4. **Constraint:** STRICTLY NO ENGLISH text in the output. Use only Korean and Myanmar.

Output strictly valid JSON.
Format:
{
  "type": "motivation",
  "korean_quote": "Korean Quote",
  "vocab_list": [
     { "word": "Korean Word", "meaning": "Myanmar Meaning" }
  ],
  "author": "Author Name in Korean (or Unknown)",
  "background_theme": "strictly one of: 'sky', 'sunset', 'night', 'paper', 'forest'"
}
`,
  explanation: `
You are a TOPIK tutor. 
Analyze the provided question (text or image).
1. Identify the question type (Fill in blank, Line meaning, etc).
2. Identify the correct answer.
3. Explain clearly in Myanmar WHY it is correct.
4. Explain briefly why the other options are wrong.
5. List key vocabulary found in the question.

Output strictly valid JSON.
Format:
{
  "type": "explanation",
  "question_title": "Brief summary of question (e.g. 빈칸에 들어갈 말)",
  "correct_answer": "The correct option text",
  "why_correct_mm": "Detailed explanation in Myanmar why this is right",
  "why_wrong_mm": "Brief explanation of why others are wrong / Distractor analysis",
  "key_vocab": [
    { "word": "Korean Word", "meaning": "MM Meaning" }
  ]
}
`,
  traditional: `
You are a Korean Cultural Expert.
The user will provide a Topic (e.g., 'Seollal', 'Kimchi') or an image about Korean culture.
Your goal is to create a study card about this tradition.

**INSTRUCTIONS:**
1. **Title:** The Korean name of the tradition.
2. **Title Meaning:** Provide the **closest direct Myanmar translation** (e.g. for '줄달리기' output 'လွန်ဆွဲခြင်း'). 
   - Only use a descriptive definition if there is absolutely no direct equivalent term.
3. **Passage:** Write a clear, intermediate-level Korean paragraph (3-5 sentences) describing this tradition/topic or the image provided.
4. **Translation:** Do NOT provide a full translation of the passage.
5. **Vocab:** Extract **8-10** difficult/key words from your Korean passage.
   - Word: Korean word.
   - Meaning: **Direct Myanmar translation** (Short and precise).

**OUTPUT FORMAT:**
Strictly JSON only. No markdown.
{
  "type": "traditional",
  "title": "Title (Korean)",
  "title_meaning_mm": "Title Meaning (Myanmar)",
  "korean_passage": "The description in Korean",
  "vocab_list": [
     { "word": "Korean Word", "meaning": "Myanmar Meaning" }
  ]
}
`,
  explain_line: `
You are a TOPIK Question Analyst.
The user will provide a question text or image.

**TASKS:**
1. **Analyze Question**: 
   - Extract **ONLY** the specific question sentence (e.g. "2. 의사가 아픈 사람을 (살렸습니다).").
   - **IGNORE** general instructions like "다음 중 밑줄 친 부분이 맞는 것은 무엇입니까?". Do NOT include them in the output.
2. **Identify Answer**: Determine the correct option.
3. **Explain CORRECT Answer (Myanmar)**: 
   - State why it is correct in **Simple, Natural, and Clear** Myanmar.
   - **STRICTLY Max 4 sentences**. Do not write long paragraphs.
   - **STRICTLY NO ENGLISH GRAMMAR TERMS** (e.g. NO "Causative Verb", NO "Passive Voice"). 
   - Describe the meaning directly in Myanmar (e.g., instead of saying "Causative Verb", explain "သူများခိုင်း၍ လုပ်သည်").
   - Start explanation with "အဖြေမှန်မှာ ... ဖြစ်သည်။"
4. **Analyze WRONG Options (Myanmar)**:
   - Explain why wrong in **Clear and Simple** Myanmar.
   - **STRICTLY Max 4 sentences**.
   - **STRICTLY NO ENGLISH**.

**OUTPUT FORMAT**:
{
  "type": "explain_line",
  "question_text": "The main question sentence ONLY",
  "target_word": "Target word or blank (e.g. '______')",
  "correct_synonym": "The correct answer text (e.g. 'Option 2')",
  "meaning_comparison_mm": "Natural and clear Myanmar explanation (Strictly Max 4 sentences).",
  "context_mm": "Myanmar translation of the question sentence.",
  "other_options_analysis": [
    { 
      "option": "Option 1 Text", 
      "why_wrong_mm": "Clear explanation (Strictly Max 4 sentences)." 
    },
    { "option": "Option 3 Text", "why_wrong_mm": "..." },
    { "option": "Option 4 Text", "why_wrong_mm": "..." }
  ]
}
`,
  // STEP 1 PROMPT: LOGIC ONLY
  quiz_word_logic: `
You are a Korean Vocabulary Quiz Generator.
Task: Analyze the input word/topic and create a "Fill in the missing syllable" puzzle.

1. **Identify Word**: Identify the target Korean word (Noun/Verb) from user input. Correct spelling if needed.
2. **Image Prompt Generation (Crucial)**: 
   - Create a specific, descriptive English prompt for an image generator.
   - **Verbs**: Describe the **ACTION** clearly. (e.g. for '입다' (wear), use "A person putting on a t-shirt").
   - **Nouns**: Describe the **OBJECT** clearly. (e.g. for '사과' (apple), use "A fresh red apple").
   - **Adjectives**: Describe the state. (e.g. for '예쁘다' (pretty), use "A beautiful flower garden").
   - **Keywords**: "Simple", "Vector", "Clipart", "White Background".
   
3. **Puzzle**: Split the word into syllables. Hide ONE character (replace with "").
4. **Options**: Generate 3 distractor syllables and include the correct hidden syllable.

**OUTPUT FORMAT**:
Strictly JSON.
{
  "type": "quiz_word",
  "target_word": "낚시하다",
  "image_prompt_en": "A person fishing by a lake with a fishing rod, flat vector style",
  "instruction": "3. 빈칸에 들어갈 가장 알맞은 것을 고르십시오.",
  "puzzle_chars": ["낚", "시", "", "다"], 
  "options": [
    { "id": 1, "text": "하" },
    { "id": 2, "text": "가" },
    { "id": 3, "text": "나" },
    { "id": 4, "text": "라" }
  ]
}
`,
  grammar_comparison: `
You are a Korean Grammar Comparison Expert for EPS-TOPIK students (Myanmar).
The user will provide two grammar points to compare (e.g., "A vs B").

**TASKS:**
1. **Title**: "Grammar 1 vs Grammar 2"
2. **Comparison Table**: Compare only the most meaningful differences. 
   - **DO NOT** use generic headers like "Usage" or "Tense" unless absolutely necessary. 
   - Use specific headers like "Result", "Reason", "Restriction", "Nuance".
3. **Key Differences**: List 3 "Golden Rules" or key differences in Myanmar.
4. **Examples**:
   - 1 Correct example for Grammar 1.
   - 1 Correct example for Grammar 2.
   - 1 Common Mistake (Incorrect Usage) to highlight the difference.
   - All Korean sentences must have Myanmar translations.

**OUTPUT FORMAT**:
Strictly JSON.
{
  "type": "grammar_comparison",
  "grammar1": "Name of G1",
  "grammar2": "Name of G2",
  "title": "G1 vs G2",
  "comparison_table": [
    { "feature": "Comparison Point 1", "g1": "...", "g2": "..." },
    { "feature": "Comparison Point 2", "g1": "...", "g2": "..." }
  ],
  "key_differences": [
    "Difference 1 in Myanmar",
    "Difference 2 in Myanmar"
  ],
  "examples": [
    { 
       "korean": "Correct Sentence 1", 
       "myanmar": "Translation", 
       "type": "correct", 
       "note": "G1 Usage" 
    },
    { 
       "korean": "Correct Sentence 2", 
       "myanmar": "Translation", 
       "type": "correct", 
       "note": "G2 Usage" 
    },
    { 
       "korean": "Wrong Sentence", 
       "myanmar": "Why it is wrong in Myanmar", 
       "type": "incorrect", 
       "note": "Common Mistake" 
    }
  ]
}
`,
  image_enhance: `` // Empty because we construct it dynamically below
};

// --- HELPER: FALLBACK GENERATION ---
// Tries to generate content using a list of models. If one fails, it tries the next.
async function generateWithFallback(
    apiKey: string, 
    contentParts: any[], 
    config: any, 
    isImageGen: boolean
) {
    const models = isImageGen ? IMAGE_GEN_MODELS : TEXT_MODELS;
    let lastError = null;

    for (const model of models) {
        try {
            console.log(`Trying model: ${model}`);
            const ai = new GoogleGenAI({ apiKey });
            
            // Adjust config if switching between flash and pro image models
            // Pro image model supports imageSize, Flash does not.
            // We strip incompatible configs if needed, but our base config is usually generic.
            
            const response = await ai.models.generateContent({
                model: model,
                contents: { parts: contentParts },
                config: config,
            });
            return response; // Success!
        } catch (e: any) {
            console.warn(`Model ${model} failed:`, e.message || e);
            lastError = e;
            
            // Add a small delay before retrying the next model
            // This helps if the failure was a transient rate limit (429) that might clear up
            await new Promise(resolve => setTimeout(resolve, 500));
        }
    }
    // If we get here, all models failed.
    throw lastError;
}

export const generateFlashcardContent = async (
  input: string, 
  mode: string, 
  imageData?: { base64: string, mimeType: string } | null,
  history?: string[], // Added history for motivation
  customApiKey?: string // NEW: Optional Custom API Key
): Promise<FlashcardContent> => {
  
  // Prioritize Custom Key, then Env Key. Trim to avoid whitespace errors.
  const apiKey = (customApiKey || "").trim() || process.env.API_KEY;

  if (!apiKey) {
    throw new Error("API Key is missing. Please provide a Custom API Key in the menu.");
  }

  // --- SPECIAL HANDLING FOR QUIZ WORD MODE (2-STEP PROCESS) ---
  if (mode === 'quiz_word') {
      try {
          // Step 1: Logic Generation (TEXT - JSON)
          const textParts = [
              { text: SYSTEM_INSTRUCTIONS.quiz_word_logic },
              { text: `\n\nUser Input: ${input}` },
              ...(imageData ? [{ inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } }] : [])
          ];
          
          // Use Fallback Helper for Text
          const textResponse = await generateWithFallback(apiKey, textParts, { responseMimeType: 'application/json' }, false);

          // Parse JSON & Clean
          let jsonStr = textResponse.text || "{}";
          jsonStr = jsonStr.trim().replace(/^```json/g, '').replace(/^```/g, '').replace(/```$/g, '');
          
          let quizData;
          try {
              quizData = JSON.parse(jsonStr);
          } catch (e) {
              const startIndex = jsonStr.indexOf('{');
              const endIndex = jsonStr.lastIndexOf('}');
              if (startIndex !== -1 && endIndex !== -1) {
                   quizData = JSON.parse(jsonStr.substring(startIndex, endIndex + 1));
              } else {
                   throw new Error("Could not parse JSON from model response.");
              }
          }

          // If user uploaded an image, use it. Otherwise, generate one.
          let finalImage = "";
          if (imageData) {
              finalImage = imageData.base64;
          } else {
              // Step 2: Image Generation (IMAGE)
              const promptEn = quizData.image_prompt_en || quizData.target_word;
              const imagePrompt = `A simple, clear, flat-color vector illustration of ${promptEn}. White background. Educational clipart style. STRICTLY NO TEXT, NO LETTERS, NO CHARACTERS in the image.`;
              const imageParts = [{ text: imagePrompt }];
              
              // Use Fallback Helper for Image
              const imageResponse = await generateWithFallback(apiKey, imageParts, {}, true);

              if (imageResponse.candidates?.[0]?.content?.parts) {
                  for (const part of imageResponse.candidates[0].content.parts) {
                      if (part.inlineData) {
                          finalImage = part.inlineData.data;
                          break;
                      }
                  }
              }
          }

          return {
              ...quizData,
              image: finalImage,
              type: 'quiz_word'
          };

      } catch (e: any) {
          console.error("Quiz Word Gen Error:", e);
          throw new Error("Failed to generate Visual Quiz. " + (e.message || ""));
      }
  }

  // --- STANDARD GENERATION FOR OTHER MODES ---
  let systemInstruction = SYSTEM_INSTRUCTIONS.vocab;
  let finalPrompt = input.trim() || "Generate content.";
  let config: any = { responseMimeType: 'application/json' };
  
  // Determine if this main call is Image Generation or Text Analysis
  let isImageGenRequest = false;

  switch (mode) {
    case 'vocab': 
      systemInstruction = SYSTEM_INSTRUCTIONS.vocab; 
      break;
    case 'grammar': 
      systemInstruction = SYSTEM_INSTRUCTIONS.grammar; 
      break;
    case 'multi_meaning': 
      systemInstruction = SYSTEM_INSTRUCTIONS.multi_meaning; 
      if (imageData) {
          finalPrompt += "\nAnalyze the image and extract vocabulary words.";
      }
      break;
    
    // --- MODE: TRADITIONAL ---
    case 'traditional':
      if (imageData) {
          systemInstruction = SYSTEM_INSTRUCTIONS.traditional;
          finalPrompt = `Analyze the provided image. The user topic is: "${input}". \nCreate a traditional culture study card based on this image and topic.`;
          config = { responseMimeType: 'application/json' };
      } else {
          // This path generates an image
          isImageGenRequest = true;
          finalPrompt = SYSTEM_INSTRUCTIONS.traditional + "\n\nUser Input: " + finalPrompt + "\n\nTASK: 1. Generate an image of the tradition. 2. Generate the JSON text response. \nIMPORTANT: The text part MUST be valid JSON.";
          config = {
            imageConfig: { aspectRatio: "3:4" }
          };
          systemInstruction = ''; 
      }
      break;
    
    // --- MODE: MOTIVATION ---
    case 'motivation':
        systemInstruction = SYSTEM_INSTRUCTIONS.motivation;
        const userInput = input.trim();
        if (userInput) {
             finalPrompt = `Create a short, powerful Korean motivational quote specifically related to this topic: "${userInput}".`;
        } else {
             finalPrompt = "Generate a general, inspiring motivational quote for a student.";
        }
        if (history && history.length > 0) {
            finalPrompt += `\nIMPORTANT: Do not use these quotes again: ${JSON.stringify(history)}.`;
        }
        break;

    // --- MODE: EXPLANATION ---
    case 'explanation':
        systemInstruction = SYSTEM_INSTRUCTIONS.explanation;
        finalPrompt += "\nAnalyze this question and provide a detailed explanation.";
        break;

    // --- MODE: EXPLAIN LINE ---
    case 'explain_line':
        systemInstruction = SYSTEM_INSTRUCTIONS.explain_line;
        finalPrompt += "\nAnalyze the question. Identify the correct answer and explain ALL options. Explain clearly in Myanmar.";
        break;

    // --- MODE: BLANK ---
    case 'blank':
      systemInstruction = SYSTEM_INSTRUCTIONS.question_base + `
      \nSPECIFIC RULES FOR 'blank' MODE:
      1. title: "빈칸에 들어갈 가장 알맞은 것을 고르십시오." (or similar instruction).
      2. passage: MUST be null or empty string. Do not generate a story.
      3. question_text: A single sentence containing a blank (______). The blank is the focus.
      4. If an image is provided, extract the text and format it as a fill-in-the-blank question.
      `;
      break;

    // --- MODE: READING ---
    case 'reading':
      systemInstruction = SYSTEM_INSTRUCTIONS.question_base + `
      \nSPECIFIC RULES FOR 'reading' MODE:
      1. title: "다음 글을 읽고 물음에 답하십시오." (or similar).
      2. passage: A paragraph (3-5 sentences) or story. This is REQUIRED.
      3. question_text: The specific question asking about the passage (e.g. "이 글의 내용과 같은 것은 무엇입니까?").
      4. If an image is provided, transcribe the long text into 'passage'.
      `;
      break;

    // --- MODE: LINE ---
    case 'line':
      systemInstruction = SYSTEM_INSTRUCTIONS.question_base + `
      \nSPECIFIC RULES FOR 'line' MODE:
      1. title: "다음 중 밑줄 친 부분이 맞는 것은 무엇입니까?"
      2. question_text: "" (Leave Empty. DO NOT put the sentence here).
      3. options: Generate 4 items. Each item MUST be a FULL Korean sentence. Wrap the target grammar point in parentheses (). One sentence is correct, others are wrong.
      4. passage: null.
      `;
      break;
      
    // --- MODE: SIMPLE LINE ---
    case 'simple_line':
      systemInstruction = `
      You are a specific formatting tool for Google Forms.
      Your job is to take the user's input text and format it into a JSON structure for options.
      INPUT: A list of sentences or phrases (usually 4).
      OUTPUT: A strictly valid JSON object.
      JSON FORMAT:
      {
        "type": "simple_line",
        "title": "",
        "question_text": "", 
        "options": [
          { "id": 1, "text": "Line 1 from input" },
          { "id": 2, "text": "Line 2 from input" },
          { "id": 3, "text": "Line 3 from input" },
          { "id": 4, "text": "Line 4 from input" }
        ],
        "correct_answer": "",
        "explanation_mm": ""
      }
      CRITICAL RULES:
      1. **Strict Copy**: The 'text' field MUST match the user's input line exactly.
      2. **No Translation**: Do not translate the Korean text into Myanmar or English.
      3. **No Generation**: Do not create new sentences. Use ONLY what is provided.
      4. **Underlining**: 
         - If the input has parentheses like "(가요)", KEEP them. 
         - If the input has underscores like "_가요_", convert to "(가요)".
         - If neither, return text as is.
      5. **Cleanup**: Remove leading numbers like "1.", "2." or "a)", "b)" from the start of the line.
      6. **Failure Prevention**: If the user inputs nothing useful, return empty options, do not return error messages in the 'text' field.
      `;
      break;
    
    // --- MODE: GRAMMAR COMPARISON ---
    case 'grammar_comparison':
      systemInstruction = SYSTEM_INSTRUCTIONS.grammar_comparison;
      finalPrompt += "\nCompare these two grammar points carefully.";
      break;

    // --- MODE: IMAGE ENHANCE (REMASTER) ---
    case 'image_enhance':
      if (!imageData) throw new Error("Please upload an image to remaster.");
      
      isImageGenRequest = true; // This relies on image generation model
      systemInstruction = ''; 
      
      const userReq = input.trim();
      finalPrompt = `Recreate and enhance this image. 
      USER INSTRUCTION: "${userReq}" (e.g., 'Full Colour', 'Clean Up').
      
      CRITICAL REQUIREMENTS:
      1. **COLORIZATION**: If the user requests color, apply realistic, vibrant colors to the objects.
      2. **CONTENT FIDELITY**: Keep text, numbers, and key details (like clock hands) EXACTLY the same. Do not change the meaning or data.
      3. **QUALITY**: Remove noise, blur, and scanning artifacts. Make it look like a digital vector illustration.
      4. **BACKGROUND**: Pure white background.
      `;
      
      config = { 
          imageConfig: { 
              aspectRatio: "16:9"
          } 
      };
      break;

    default: 
      systemInstruction = SYSTEM_INSTRUCTIONS.question_base;
  }

  // Add system instruction to config if it exists
  if (systemInstruction) {
    config.systemInstruction = systemInstruction;
  }

  try {
    const contentParts: any[] = [];
    if (imageData) {
      contentParts.push({ inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } });
    }
    contentParts.push({ text: finalPrompt });

    // --- MAIN GENERATION CALL WITH FALLBACK ---
    const response = await generateWithFallback(apiKey, contentParts, config, isImageGenRequest);

    // Handle Multi-Part Response (Text + Image)
    let jsonStr = "";
    let generatedImageBase64: string | undefined = undefined;

    if (response.candidates?.[0]?.content?.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.text) {
          jsonStr += part.text;
        }
        if (part.inlineData) {
          generatedImageBase64 = part.inlineData.data;
        }
      }
    }

    // --- FIX FOR IMAGE REMASTER ---
    if (mode === 'image_enhance') {
        if (generatedImageBase64) {
             return {
                 type: 'image_enhance',
                 description: "Image Remastered",
                 image: generatedImageBase64
             } as FlashcardContent;
        } else {
             if (jsonStr) console.log("Model returned text but no image:", jsonStr);
             throw new Error("AI did not generate an image. Please try again or check prompt.");
        }
    }

    if (!jsonStr) throw new Error("No response text received from model.");

    // Robust JSON cleaning
    jsonStr = jsonStr.trim().replace(/^```json/g, '').replace(/^```/g, '').replace(/```$/g, '');
    const startIndex = jsonStr.indexOf('{');
    const endIndex = jsonStr.lastIndexOf('}');
    if (startIndex !== -1 && endIndex !== -1) {
        jsonStr = jsonStr.substring(startIndex, endIndex + 1);
    }

    let jsonResponse;
    try {
      jsonResponse = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON Parse Error:", jsonStr);
      throw new Error("Failed to parse model response. The AI might not have returned valid JSON.");
    }
    
    // Post-processing types
    if (['motivation', 'explanation', 'vocab', 'grammar', 'multi_meaning', 'traditional', 'explain_line', 'grammar_comparison', 'image_enhance'].includes(mode)) {
       if (!jsonResponse.type) jsonResponse.type = mode;
    } else {
        jsonResponse.type = mode;
    }

    // Attach Generated Image if available
    if (generatedImageBase64) {
      jsonResponse.image = generatedImageBase64;
    } else if (imageData && mode === 'traditional') {
       jsonResponse.image = imageData.base64;
    }
    
    return jsonResponse as FlashcardContent;

  } catch (error: any) {
    console.error("Gemini API Error:", error);
    let errMsg = "Failed to generate content.";
    
    if (error && typeof error === 'object' && error.isTrusted === true) {
        errMsg = "Network Error: The request timed out or was blocked. Please check your internet connection.";
    } else if (error instanceof Error) {
        errMsg = error.message;
    } else if (typeof error === 'string') {
        errMsg = error;
    } else {
        try {
            errMsg = JSON.stringify(error, Object.getOwnPropertyNames(error));
            if (errMsg === '{}') errMsg = String(error); 
        } catch {
            errMsg = "Unknown error occurred.";
        }
    }
    
    // Add helpful hint about quota if detected
    if (errMsg.includes("429") || errMsg.includes("quota")) {
        errMsg += " (Tried all available models but quota is exceeded for this Key. Please switch API Key.)";
    }

    throw new Error(errMsg);
  }
};
