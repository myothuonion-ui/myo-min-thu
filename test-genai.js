import { GoogleGenAI } from "@google/genai";
try {
  const ai = new GoogleGenAI({ apiKey: "fake-key" });
  console.log("Init OK");
} catch(e) {
  console.error("Init Error:", e);
}
