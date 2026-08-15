const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

const oldTryCatch = `              // Use Fallback Helper for Image - wrapped in try/catch to avoid breaking text gen on 403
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

const newTryCatch = `              // Use Fallback Helper for Image
              const imageResponse = await generateWithFallback(apiKey, imageParts, {}, true);

              if (imageResponse.candidates?.[0]?.content?.parts) {
                  for (const part of imageResponse.candidates[0].content.parts) {
                      if (part.inlineData) {
                          finalImage = part.inlineData.data;
                          break;
                      }
                  }
              }`;

if (code.includes(oldTryCatch)) {
    code = code.replace(oldTryCatch, newTryCatch);
    fs.writeFileSync(path, code);
    console.log("Reverted try/catch in quiz_word!");
} else {
    console.log("Could not find try/catch block.");
}
