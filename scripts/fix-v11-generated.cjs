const fs = require('fs');
const path = 'App.tsx';
let s = fs.readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
s = s.replace(/alert\('Image saved successfully\.\s*' \+ savedPath\);/g, "alert('Image saved successfully: ' + savedPath);");
fs.writeFileSync(path, s);
console.log('Normalized generated MT EPS TOPIK v1.1 source');
