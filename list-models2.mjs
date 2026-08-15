import { GoogleGenAI } from "@google/genai";
async function list() {
  const ai = new GoogleGenAI({});
  const response = await ai.models.list();
  console.log(response);
}
list();
