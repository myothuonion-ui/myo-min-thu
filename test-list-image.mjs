import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({});
  const response = await ai.models.list();
  for (const m of response) {
    if (m.name.includes("image")) {
      console.log(m.name);
    }
  }
}
test();
