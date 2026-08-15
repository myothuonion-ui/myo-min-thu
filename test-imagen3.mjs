import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({}); 
  try {
    const res = await ai.models.generateImages({
      model: 'imagen-4.0-generate-001',
      prompt: 'A cat',
    });
    console.log("Success 4.0");
  } catch (e) {
    console.log("Error 4.0:", e.message);
  }
}
test();
