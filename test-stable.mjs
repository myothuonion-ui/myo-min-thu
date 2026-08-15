import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({}); 
  const TEXT_MODELS = [
    'gemini-flash-latest', 'gemini-pro-latest'
  ];
  for (const model of TEXT_MODELS) {
    try {
      console.log("Trying", model);
      await ai.models.generateContent({
        model: model,
        contents: "hi"
      });
      console.log("Success with", model);
    } catch (e) {
      console.log("Error:", e.message);
    }
  }
}
test();
