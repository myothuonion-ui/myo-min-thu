import { GoogleGenAI } from "@google/genai";
async function test() {
  const ai = new GoogleGenAI({});
  const response = await ai.models.list();
  const arr = response.models || response;
  // let's just log the raw JSON
  // console.log(JSON.stringify(arr, null, 2));
  // Find all models with 'image' in name
  for (const m of arr) {
    if (m.name && m.name.includes('image')) console.log(m.name);
  }
}
test();
