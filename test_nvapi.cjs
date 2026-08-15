const key = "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";
async function test() {
    const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${key}`
        },
        body: JSON.stringify({
            model: "z-ai/glm-5.2",
            messages: [{ role: "user", content: "Hello" }]
        })
    });
    console.log("Status:", res.status);
    const txt = await res.text();
    console.log("Response:", txt);
}
test();
