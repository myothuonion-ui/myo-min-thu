const fs = require('fs');
const path = './types.ts';
let code = fs.readFileSync(path, 'utf8');

if (!code.includes('image_error')) {
    code = code.replace('image?: string; // Base64 generated image', 'image?: string; // Base64 generated image\n  image_error?: string;');
    fs.writeFileSync(path, code);
    console.log("Added image_error to types.ts");
}
