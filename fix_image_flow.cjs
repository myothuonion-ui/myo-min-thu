const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

const oldImageFlow = `        // --- FLOW 1: IMAGE GENERATION ONLY (Gemini Only) ---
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
        }`;

const newImageFlow = `        // --- FLOW 1: IMAGE GENERATION (Gemini Extract -> Cloudflare Generate) ---
        // 'quiz_word' handles its own flow above. This is for 'image_enhance'
        
        if (!cfAccountId || !cfApiToken) {
            throw new Error("Cloudflare Account ID and API Token are required for image generation.");
        }

        const contentParts: any[] = [];
        if (imageData) {
          contentParts.push({ inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } });
        }
        contentParts.push({ text: finalPrompt });

        // Step 1: Use Gemini (TEXT) to analyze the image and generate a descriptive prompt for Cloudflare
        const promptResponse = await generateWithFallback(apiKey, contentParts, config, false); // false = Text Model
        let generatedPrompt = "";
        if (promptResponse.candidates?.[0]?.content?.parts) {
          for (const part of promptResponse.candidates[0].content.parts) {
            if (part.text) generatedPrompt += part.text;
          }
        }
        
        if (!generatedPrompt) {
            throw new Error("Failed to generate image description from Gemini.");
        }
        
        // Step 2: Use Cloudflare to generate the actual image
        generatedImageBase64 = await generateCloudflareImage(generatedPrompt, cfAccountId, cfApiToken);
        jsonStr = "{}"; // No text needed for UI`;

if (code.includes(oldImageFlow)) {
    code = code.replace(oldImageFlow, newImageFlow);
    fs.writeFileSync(path, code);
    console.log("Updated image flow to Cloudflare");
} else {
    console.log("Could not find old image flow");
}
