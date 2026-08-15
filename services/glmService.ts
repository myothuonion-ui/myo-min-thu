export async function callGLM52(apiKey: string, prompt: string): Promise<string> {
    const endpoint = "https://open.bigmodel.cn/api/paas/v4/chat/completions";
    const response = await fetch(endpoint, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: "glm-4", // Zhipu's latest model, effectively GLM-4/5
            messages: [{ role: "user", content: prompt }]
        })
    });
    if (!response.ok) {
        throw new Error("GLM API Error: " + response.statusText);
    }
    const data = await response.json();
    return data.choices[0].message.content;
}
