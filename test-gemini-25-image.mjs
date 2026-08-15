import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({}); 
  try {
    const res = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: "A red cat"
    });
    console.log("Keys in response:", Object.keys(res));
    console.log("Candidates:", JSON.stringify(res.candidates, null, 2).substring(0, 500));
  } catch (e) {
    console.log("Error generateContent:", e.message);
  }
}
test();
