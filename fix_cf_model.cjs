const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

// Change model to flux-1-schnell
code = code.replace('@cf/black-forest-labs/flux-2-klein-4b', '@cf/black-forest-labs/flux-1-schnell');

// Fix response handling
const oldHandling = `      const result = await response.json();
      
      if (!result.success || !result.result || !result.result.image) {
         return res.status(500).json({ error: 'Empty or invalid image response from Cloudflare' });
      }

      // Result image is a base64 string
      const base64Image = result.result.image;
      res.json({ image: base64Image });`;

const newHandling = `      const contentType = response.headers.get('content-type') || '';
      
      if (contentType.includes('application/json')) {
          const result = await response.json();
          if (result.success && result.result && result.result.image) {
              return res.json({ image: result.result.image });
          }
          return res.status(500).json({ error: 'Invalid JSON response from CF: ' + JSON.stringify(result) });
      } else {
          // It's likely a binary image buffer
          const arrayBuffer = await response.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const base64Image = buffer.toString('base64');
          return res.json({ image: base64Image });
      }`;

code = code.replace(oldHandling, newHandling);
fs.writeFileSync('server.ts', code);
console.log("Updated server.ts for CF integration");
