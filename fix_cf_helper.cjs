const fs = require('fs');
const path = './services/geminiService.ts';
let code = fs.readFileSync(path, 'utf8');

const cfHelper = `
async function generateCloudflareImage(prompt: string, accountId: string, apiToken: string): Promise<string> {
    const response = await fetch('/api/generate-image', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            prompt,
            accountId,
            apiToken
        })
    });

    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to generate image via Cloudflare');
    }

    const data = await response.json();
    return data.image; // base64 string
}
`;

if (!code.includes('generateCloudflareImage')) {
    code = code.replace('export const generateFlashcardContent =', cfHelper + '\nexport const generateFlashcardContent =');
    fs.writeFileSync(path, code);
    console.log("Added generateCloudflareImage helper");
}
