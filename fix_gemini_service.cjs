const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

// 1. Update TEXT_MODELS
const oldTextModels = `const TEXT_MODELS = [
    'gemini-3.1-pro-preview',
    'gemini-3.1-pro',
    'gemini-3.0-pro',
    'gemini-2.5-pro',
    'gemini-2.5-flash',
    'gemini-2.0-flash'
];`;
const newTextModels = `const TEXT_MODELS = [
    'gemini-3.1-pro-preview',
    'gemini-3.1-pro',
    'gemini-3.0-pro',
    'gemini-2.5-pro',
    'gemini-2.5-flash',
    'gemini-flash-latest',
    'gemini-pro-latest'
];`;
code = code.replace(oldTextModels, newTextModels);

// 2. Wrap image generation in quiz_word in try/catch
const oldImgGen = `              // Use Fallback Helper for Image
              const imageResponse = await generateWithFallback(apiKey, imageParts, {}, true);

              if (imageResponse.candidates?.[0]?.content?.parts) {
                  for (const part of imageResponse.candidates[0].content.parts) {
                      if (part.inlineData) {
                          finalImage = part.inlineData.data;
                          break;
                      }
                  }
              }`;

const newImgGen = `              // Use Fallback Helper for Image - wrapped in try/catch to avoid breaking text gen on 403
              try {
                  const imageResponse = await generateWithFallback(apiKey, imageParts, {}, true);

                  if (imageResponse.candidates?.[0]?.content?.parts) {
                      for (const part of imageResponse.candidates[0].content.parts) {
                          if (part.inlineData) {
                              finalImage = part.inlineData.data;
                              break;
                          }
                      }
                  }
              } catch (imgErr: any) {
                  console.warn("Quiz Image Generation skipped/failed (possibly due to 403 Permission Denied):", imgErr.message);
                  // We continue without the image. finalImage remains empty.
              }`;
code = code.replace(oldImgGen, newImgGen);

fs.writeFileSync(path, code);
console.log("Fixed models and added try/catch for quiz_word image!");
