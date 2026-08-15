const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');
code = code.replace("app.get('*',", "app.get('*all',");
fs.writeFileSync('server.ts', code);
