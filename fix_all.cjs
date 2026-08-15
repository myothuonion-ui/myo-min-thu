const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

// 1. Revert models
code = code.replace(
  "const IMAGE_GEN_MODELS = [\n    'imagen-3.0-generate-002'\n];",
  "const IMAGE_GEN_MODELS = [\n    'gemini-3.1-flash-image',\n    'gemini-3.1-flash-image-preview',\n    'gemini-3-pro-image',\n    'gemini-2.5-flash-image'\n];"
);

// 2. Revert the image generation block to use generateContent again
const oldBlock = `            let response;
            if (isImageGen) {
                // Try to extract prompt string from contentParts
                let imagePrompt = "";
                for (const part of contentParts) {
                    if (part.text) imagePrompt += part.text + " ";
                }
                const imageRes = await ai.models.generateImages({
                    model: model,
                    prompt: imagePrompt.trim(),
                    config: {
                        numberOfImages: 1,
                        aspectRatio: config?.imageConfig?.aspectRatio || "1:1",
                        outputMimeType: "image/jpeg",
                    }
                });
                
                // Construct a mock response to match the generateContent structure expected below
                response = {
                    candidates: [
                        {
                            content: {
                                parts: [
                                    {
                                        inlineData: {
                                            mimeType: "image/jpeg",
                                            data: imageRes.generatedImages[0].image.imageBytes
                                        }
                                    }
                                ]
                            }
                        }
                    ]
                };
            } else {
                response = await ai.models.generateContent({
                    model: model,
                    contents: { parts: contentParts },
                    config: config,
                });
            }
            return response; // Success!`;

const newBlock = `            const response = await ai.models.generateContent({
                model: model,
                contents: { parts: contentParts },
                config: config,
            });
            return response; // Success!`;

code = code.replace(oldBlock, newBlock);

fs.writeFileSync(path, code);
console.log("Reverted to generateContent with correct image models!");
