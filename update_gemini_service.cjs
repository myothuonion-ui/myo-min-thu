const fs = require('fs');
const path = './services/geminiService.ts';

let code = fs.readFileSync(path, 'utf8');

// 1. Add glmApiKey to function signature
code = code.replace(
  'customApiKey?: string // NEW: Optional Custom API Key',
  'customApiKey?: string, // NEW: Optional Custom API Key\n  glmApiKey?: string // NEW: GLM-5.2 API Key'
);

// 2. Locate where `const contentParts: any[] = [];` is and replace the execution block
const searchStr = `  try {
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
    }`;

const replacementStr = `  try {
    let jsonStr = "";
    let generatedImageBase64: string | undefined = undefined;

    // =========================================================================
    // 2-AI ARCHITECTURE (GEMINI + GLM-5.2) IMPLEMENTATION
    // =========================================================================
    if (isImageGenRequest) {
        // --- FLOW 1: IMAGE GENERATION ONLY (Gemini Only) ---
        // 'quiz_word' handles its own flow above. This is for 'traditional' (no image) and 'image_enhance'
        const contentParts: any[] = [];
        if (imageData) {
          contentParts.push({ inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } });
        }
        contentParts.push({ text: finalPrompt });

        const response = await generateWithFallback(apiKey, contentParts, config, true);
        if (response.candidates?.[0]?.content?.parts) {
          for (const part of response.candidates[0].content.parts) {
            if (part.text) jsonStr += part.text;
            if (part.inlineData) generatedImageBase64 = part.inlineData.data;
          }
        }
    } else {
        // --- FLOW 2 & 3: TEXT PROCESSING (Image Reading & Cross-check) ---
        
        // STEP 1: GEMINI OCR (If image is present)
        let ocrText = "";
        if (imageData) {
            const ocrPrompt = "Extract all text from this image exactly as written. If it's a question, extract the question and all options clearly.";
            const ocrParts = [
                { text: ocrPrompt },
                { inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } }
            ];
            const ocrRes = await generateWithFallback(apiKey, ocrParts, {}, false);
            ocrText = ocrRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
        }

        // STEP 2: GLM-5.2 BRAIN (Reasoning)
        let brainPrompt = \`You are an expert Korean language teacher. Analyze the following request and provide the correct answer and detailed reasoning in Korean.\\n\\nUser Input: \${finalPrompt}\\n\`;
        if (ocrText) {
            brainPrompt += \`\\nImage Content (OCR):\\n\${ocrText}\\n\`;
        }
        brainPrompt += \`\\nSystem Instructions Reference:\\n\${systemInstruction}\`;

        let brainResponse = "";
        const actualGlmKey = (glmApiKey || "").trim() || process.env.GLM_API_KEY;

        if (actualGlmKey) {
            try {
                // Using generic OpenAI-compatible endpoint for GLM (Zhipu AI)
                const endpoint = "https://open.bigmodel.cn/api/paas/v4/chat/completions";
                const res = await fetch(endpoint, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": \`Bearer \${actualGlmKey}\`
                    },
                    body: JSON.stringify({
                        model: "glm-4", // Use latest GLM version available on standard API
                        messages: [{ role: "user", content: brainPrompt }]
                    })
                });
                if (!res.ok) throw new Error("GLM API Failed: " + res.statusText);
                const data = await res.json();
                brainResponse = data.choices[0].message.content;
            } catch (e) {
                console.warn("GLM-5.2 failed, falling back to Gemini for Brain:", e);
                const brainParts = [{ text: brainPrompt }];
                const brainRes = await generateWithFallback(apiKey, brainParts, {}, false);
                brainResponse = brainRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
            }
        } else {
            // Fallback to Gemini if GLM key is missing
            const brainParts = [{ text: brainPrompt }];
            const brainRes = await generateWithFallback(apiKey, brainParts, {}, false);
            brainResponse = brainRes.candidates?.[0]?.content?.parts?.[0]?.text || "";
        }

        // STEP 3: GEMINI JUDGE (Validation & Translation)
        const judgePrompt = \`You are a strict TOPIK judge and professional translator (Gemini).
The "Brain" has analyzed a Korean question and provided the following reasoning:
<Brain Output>
\${brainResponse}
</Brain Output>

Your tasks:
1. Cross-check the Brain's reasoning for accuracy.
2. Format the final output strictly as JSON according to the System Instructions below.
3. Translate the explanations naturally into Myanmar language (Burmese) as required by the System Instructions.

System Instructions:
\${systemInstruction}
\`;
        const judgeParts = [{ text: judgePrompt }];
        const judgeRes = await generateWithFallback(apiKey, judgeParts, config, false);
        if (judgeRes.candidates?.[0]?.content?.parts) {
            for (const part of judgeRes.candidates[0].content.parts) {
                if (part.text) jsonStr += part.text;
            }
        }
    }`;

code = code.replace(searchStr, replacementStr);

fs.writeFileSync(path, code);
console.log("Updated geminiService.ts successfully.");
