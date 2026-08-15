const key = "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";
const sysPrompt = `You are an EPS-TOPIK Question Generator.
Create a fill-in-the-blank question.
Format:
{
  "type": "blank",
  "title": "빈칸에 들어갈 가장 알맞은 것을 고르십시오.",
  "question": "Sentence with [___] blank.",
  "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
  "answer": 1,
  "explanation_mm": "Myanmar explanation",
  "translation_mm": "Myanmar translation of the sentence"
}`;
const brainPrompt = `You are an expert Korean language teacher. Analyze the following input and generate the requested educational content.\n\nInput:\nmarket\n\nRequired Format:\n${sysPrompt}\n\nOutput strictly valid JSON.`;

async function test() {
    const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${key}`
        },
        body: JSON.stringify({
            model: "z-ai/glm-5.2",
            messages: [{ role: "user", content: brainPrompt }]
        })
    });
    console.log("Status:", res.status);
    const txt = await res.text();
    console.log("Response:", txt);
}
test();
