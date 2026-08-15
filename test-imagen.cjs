import { GoogleGenAI } from "@google/genai";
console.log("Checking sdk methods:", Object.keys(new GoogleGenAI({apiKey: "1"}).models));
