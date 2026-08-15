import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({});
  try {
    const response = await ai.models.generateImages({
      model: 'imagen-3.0-generate-001',
      prompt: 'a cat',
      config: {
        numberOfImages: 1,
        outputMimeType: 'image/jpeg'
      }
    });
    console.log("Success imagen-3.0-generate-001", response.generatedImages[0].image.imageBytes.substring(0, 20));
  } catch(e) {
    console.log("Error 3.0:", e.message);
  }
}
test();
