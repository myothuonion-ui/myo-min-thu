import { GoogleGenAI } from "@google/genai";
async function list() {
  const ai = new GoogleGenAI({});
  const response = await ai.models.list();
  for (const model of response) {
    if (model.name.includes("imagen") || model.name.includes("image")) {
      console.log(model.name);
    }
  }
}
list();
