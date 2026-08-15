import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({});
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-image',
      contents: 'a cat'
    });
    console.log("Success", response);
  } catch(e) {
    console.log("Error:", JSON.stringify(e));
  }
}
test();
