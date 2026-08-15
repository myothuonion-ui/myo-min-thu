const fs = require('fs');
let code = fs.readFileSync('services/geminiService.ts', 'utf8');

const targetGlm = `async function callGlmBrain(glmApiKey: string, brainPrompt: string): Promise<string> {
    const cleanKey = sanitizeKey(glmApiKey);
    if (!cleanKey) {
        throw new Error("GLM API key is missing");
    }

    const endpoint = "https://open.bigmodel.cn/api/paas/v4/chat/completions";
    const res = await fetch(endpoint, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": \`Bearer \${cleanKey}\`
        },
        body: JSON.stringify({
            model: "glm-4",
            messages: [{ role: "user", content: brainPrompt }]
        })
    });

    if (!res.ok) {
        const txt = await res.text();
        throw new Error("GLM API Failed: " + res.status + " " + txt);
    }
    const data = await res.json();
    return data.choices[0].message.content;
}`;

const replaceGlm = `async function callGlmBrain(glmApiKey: string, brainPrompt: string): Promise<string> {
    const cleanKey = sanitizeKey(glmApiKey);
    if (!cleanKey) {
        throw new Error("Nvidia API key is missing");
    }

    const endpoint = "https://integrate.api.nvidia.com/v1/chat/completions";
    const res = await fetch(endpoint, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": \`Bearer \${cleanKey}\`
        },
        body: JSON.stringify({
            model: "z-ai/glm-5.2",
            messages: [{ role: "user", content: brainPrompt }]
        })
    });

    if (!res.ok) {
        const txt = await res.text();
        throw new Error("Nvidia API Failed: " + res.status + " " + txt);
    }
    const data = await res.json();
    return data.choices[0].message.content;
}`;

code = code.replace(targetGlm, replaceGlm);

code = code.replace(
    'console.warn("GLM-5.2 failed for quiz_word, fallback to Gemini:", e);',
    'console.warn("Nvidia API failed for quiz_word, fallback to Gemini:", e);'
);

code = code.replace(
    'console.warn("GLM-5.2 failed, falling back to Gemini for Brain:", e);',
    'console.warn("Nvidia API failed, falling back to Gemini for Brain:", e);'
);

code = code.replace(
    'A Korean tutor (GLM) generated the following JSON output based on the user\'s input.',
    'A Korean tutor (Nvidia API) generated the following JSON output based on the user\'s input.'
);

fs.writeFileSync('services/geminiService.ts', code);
console.log('Fixed services/geminiService.ts for Nvidia API');

let appCode = fs.readFileSync('App.tsx', 'utf8');

appCode = appCode.replace(
    '<label className="text-xs font-bold text-slate-600">GLM-5.2 Key [Optional]</label>',
    '<label className="text-xs font-bold text-slate-600">Nvidia Key (z-ai/glm-5.2) [Optional]</label>'
);

appCode = appCode.replace(
    'placeholder="GLM-5.2 Key"',
    'placeholder="nvapi-..."'
);

fs.writeFileSync('App.tsx', appCode);
console.log('Fixed App.tsx for Nvidia API labels');
