const fs = require('fs');
let code = fs.readFileSync('components/CardQuestion.tsx', 'utf8');

code = code.replace(
  /className="flex flex-col h-full relative font-noto p-8"/,
  'className="flex flex-col flex-1 h-full relative font-noto p-8"'
);

// We should also make sure the inner container is flex-1 and allows content to stretch
// Actually, `overflow-hidden` on the inner container might cut things off if it's fixed?
// Wait, `flex flex-col` means it flows vertically. `flex-1` makes it take up remaining space.
// If its content is huge, `flex-1` doesn't shrink content, it just sets flex-grow 1.

fs.writeFileSync('components/CardQuestion.tsx', code);
console.log('Patched CardQuestion');
