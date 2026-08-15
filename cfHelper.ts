export async function generateCloudflareImage(prompt: string, accountId: string, apiToken: string): Promise<string> {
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
