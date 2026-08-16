const fs = require('fs');
let code = fs.readFileSync('components/CardQuestion.tsx', 'utf8');

// Replace `h-full` with `min-h-full` so it can stretch beyond container if needed
code = code.replace(
  /className="flex flex-col flex-1 h-full relative font-noto p-8"/g,
  'className="flex flex-col flex-1 min-h-full relative font-noto p-8"'
);

fs.writeFileSync('components/CardQuestion.tsx', code);
console.log('Patched CardQuestion');
