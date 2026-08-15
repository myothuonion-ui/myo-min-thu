import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({}); // will use API_KEY env
  try {
    const res = await ai.models.generateImages({
      model: 'imagen-3.0-generate-002',
      prompt: 'A cat',
    });
    console.log("Success");
  } catch (e) {
    console.log("Error 002:", e.message);
  }
  
  try {
    const res2 = await ai.models.generateImages({
      model: 'imagen-3.0-generate-001',
      prompt: 'A cat',
    });
    console.log("Success 001");
  } catch (e) {
    console.log("Error 001:", e.message);
  }
}
test();
