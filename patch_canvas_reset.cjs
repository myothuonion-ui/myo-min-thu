const fs = require('fs');
let code = fs.readFileSync('components/FlashcardCanvas.tsx', 'utf8');

code = code.replace(
  /useLayoutEffect\(\(\) => \{/,
  `useLayoutEffect(() => {
      // Reset before measuring
      setMeasuredHeight(null);`
);

fs.writeFileSync('components/FlashcardCanvas.tsx', code);
console.log('Patched FlashcardCanvas to reset measuredHeight');
