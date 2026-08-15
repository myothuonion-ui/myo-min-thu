import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({}); 
  try {
    const res = await ai.models.generateImages({
      model: 'gemini-3.1-flash-image',
      prompt: 'A cat',
    });
    console.log("Success with generateImages");
  } catch (e) {
    console.log("Error generateImages:", e.message);
  }
  
  try {
    const res2 = await ai.models.generateContent({
      model: 'gemini-3.1-flash-image',
      contents: "A cat"
    });
    console.log("Success with generateContent");
  } catch (e) {
    console.log("Error generateContent:", e.message);
  }
}
test();
