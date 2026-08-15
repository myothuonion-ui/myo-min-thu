const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

const search = `            const response = await ai.models.generateContent({
                model: model,
                contents: { parts: contentParts },
                config: config,
            });
            return response; // Success!`;

const replace = `            let response;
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

code = code.replace(search, replace);

fs.writeFileSync(path, code);
console.log("Updated image generation to use generateImages!");
