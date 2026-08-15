import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({}); 
  const TEXT_MODELS = [
    'gemini-3.1-pro-preview',
    'gemini-3.1-pro',
    'gemini-3.0-pro',
    'gemini-2.5-pro',
    'gemini-2.5-flash',
    'gemini-2.0-flash'
  ];
  for (const model of TEXT_MODELS) {
    try {
      console.log("Trying", model);
      await ai.models.generateContent({
        model: model,
        contents: "hi"
      });
      console.log("Success with", model);
      break;
    } catch (e) {
      console.log("Error:", e.message);
    }
  }
}
test();
