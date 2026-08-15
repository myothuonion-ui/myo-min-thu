import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({}); // Uses env var
  try {
    await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
      contents: "hi"
    });
  } catch (e) {
    console.log("Error 3.1:", e.message);
  }
}
test();
