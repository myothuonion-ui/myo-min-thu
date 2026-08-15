import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const response = await ai.models.list();
  for (const model of response) {
    if (model.name.includes("image")) {
      console.log(model.name);
    }
  }
}
test();
