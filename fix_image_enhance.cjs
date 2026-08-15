const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

const oldImageEnhance = `    case 'image_enhance':
      if (!imageData) throw new Error("Please upload an image to remaster.");
      
      isImageGenRequest = true; // This relies on image generation model
      systemInstruction = ''; 
      
      const userReq = input.trim();
      finalPrompt = \`Recreate and enhance this image. 
      USER INSTRUCTION: "\${userReq}" (e.g., 'Full Colour', 'Clean Up').
      
      CRITICAL REQUIREMENTS:
      1. **COLORIZATION**: If the user requests color, apply realistic, vibrant colors to the objects.
      2. **CONTENT FIDELITY**: Keep text, numbers, and key details (like clock hands) EXACTLY the same. Do not change the meaning or data.
      3. **QUALITY**: Remove noise, blur, and scanning artifacts. Make it look like a digital vector illustration.
      4. **BACKGROUND**: Pure white background.
      \`;
      
      config = { 
          imageConfig: { 
              aspectRatio: "16:9"
          } 
      };
      break;`;

const newImageEnhance = `    case 'image_enhance':
      if (!imageData) throw new Error("Please upload an image to remaster.");
      
      isImageGenRequest = true; // This relies on image generation model
      systemInstruction = 'You are an expert image describer.'; 
      
      const userReq = input.trim();
      // INSTEAD of asking Gemini to generate the image, ask Gemini to generate an ultra-detailed PROMPT for Cloudflare!
      finalPrompt = \`Analyze the attached image and the user instruction.
      USER INSTRUCTION: "\${userReq}"
      
      Generate a highly detailed, descriptive text prompt that can be fed into an Image Generation AI (like Flux-2) to recreate this image but enhanced according to the user instruction.
      - Describe the exact visual contents, objects, characters, text, numbers, layout.
      - Apply the user's enhancement request (e.g., if they asked for 'Full color', describe it in vibrant colors).
      - Specify 'pure white background', 'clean digital vector illustration style'.
      
      Output ONLY the raw text prompt. Do NOT wrap it in JSON. Do NOT include markdown code blocks.\`;
      
      // We need plain text back
      config = { responseMimeType: 'text/plain' };
      break;`;

if (code.includes(oldImageEnhance)) {
    code = code.replace(oldImageEnhance, newImageEnhance);
    fs.writeFileSync(path, code);
    console.log("Updated image_enhance logic");
} else {
    console.log("Could not find old image_enhance block");
}
