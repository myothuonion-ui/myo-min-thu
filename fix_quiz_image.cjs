const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

const oldQuizImgTry = `              // Use Fallback Helper for Image with Try/Catch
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

const newQuizImgTry = `              // Use Cloudflare Workers AI for Image
              try {
                  if (!cfAccountId || !cfApiToken) {
                      throw new Error("Cloudflare Account ID and API Token are required for image generation.");
                  }
                  
                  const cfImageBase64 = await generateCloudflareImage(imagePrompt, cfAccountId, cfApiToken);
                  finalImage = cfImageBase64;
              } catch (imgErr: any) {
                  console.warn("Visual Quiz Image Skipped (Cloudflare error):", imgErr.message);
                  quizData.image_error = "Image Generation Failed: " + imgErr.message;
              }`;

if (code.includes(oldQuizImgTry)) {
    code = code.replace(oldQuizImgTry, newQuizImgTry);
    fs.writeFileSync(path, code);
    console.log("Updated Quiz Word image generation to Cloudflare!");
} else {
    console.log("Could not find old Quiz Image Try block");
}
