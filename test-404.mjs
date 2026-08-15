import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({});
  const IMAGE_GEN_MODELS = [
    'gemini-3.1-flash-image',
    'gemini-3.1-flash-image-preview',
    'gemini-3-pro-image',
    'gemini-2.5-flash-image',
    'gemini-2.0-flash-image'
  ];
  for (const model of IMAGE_GEN_MODELS) {
    try {
      console.log("Trying", model);
      await ai.models.generateContent({
        model: model,
        contents: "a cat"
      });
      console.log("Success with", model);
    } catch (e) {
      console.log("Error for", model, ":", e.message);
    }
  }
}
test();
