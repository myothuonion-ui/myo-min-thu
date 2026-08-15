const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

const oldQuizImgTry = `              // Use Fallback Helper for Image
              const imageResponse = await generateWithFallback(apiKey, imageParts, {}, true);

              if (imageResponse.candidates?.[0]?.content?.parts) {
                  for (const part of imageResponse.candidates[0].content.parts) {
                      if (part.inlineData) {
                          finalImage = part.inlineData.data;
                          break;
                      }
                  }
              }`;

const newQuizImgTry = `              // Use Fallback Helper for Image with Try/Catch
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
                  console.warn("Visual Quiz Image Skipped (Billing/Quota limit):", imgErr.message);
                  quizData.image_error = "Image Generation Failed: Google no longer allows free-tier API keys to generate images. Please use a Paid/Billing-enabled API key to see images.";
              }`;

code = code.replace(oldQuizImgTry, newQuizImgTry);

const oldAppError = `errMsg = "Permission Denied: Your API key does not have access to these Gemini models. Please ensure the 'Generative Language API' is enabled in your Google Cloud Project and your key has the right permissions.";`;
const newAppError = `errMsg = "Permission Denied (403): Image generation requires a Paid/Billing-enabled API Key now. Google has restricted free-tier keys from generating images. Your text features will still work, but image cards require a paid key.";`;

code = code.replace(oldAppError, newAppError);
fs.writeFileSync(path, code);
console.log("Fixed geminiService.ts");

const appPath = './App.tsx';
let appCode = fs.readFileSync(appPath, 'utf8');
const oldAppTsxErr = `msg = "Access Denied. Ensure your API Key is valid and has 'Generative Language API' enabled in Google Cloud Console.";`;
const newAppTsxErr = `msg = "Access Denied. Image generation requires a Paid/Billing-enabled API Key now. Google has restricted free-tier keys from generating images. Text features will still work, but image cards require a paid key.";`;
appCode = appCode.replace(oldAppTsxErr, newAppTsxErr);
fs.writeFileSync(appPath, appCode);
console.log("Fixed App.tsx");

