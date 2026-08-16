const fs = require('fs');
let code = fs.readFileSync('components/FlashcardCanvas.tsx', 'utf8');

if (!code.includes('useLayoutEffect')) {
    code = code.replace(
        "import React, { forwardRef } from 'react';",
        "import React, { forwardRef, useState, useLayoutEffect, useRef } from 'react';"
    );
}

// Add state and ref
code = code.replace(
    "export const FlashcardCanvas = forwardRef<HTMLDivElement, Props>(({ data, page }, ref) => {",
    `export const FlashcardCanvas = forwardRef<HTMLDivElement, Props>(({ data, page }, ref) => {
  const [measuredHeight, setMeasuredHeight] = useState<number | null>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
      if (data.type === 'reading' || data.type === 'blank') {
          // A small timeout to ensure DOM is fully painted with dynamic content
          const timer = setTimeout(() => {
              if (innerRef.current) {
                  const scrollH = innerRef.current.scrollHeight;
                  // We only care if it exceeds the base height
                  setMeasuredHeight(scrollH);
              }
          }, 100);
          return () => clearTimeout(timer);
      } else {
          setMeasuredHeight(null);
      }
  }, [data]);
`
);

// We need to find `height: data.type === 'reading' ? 'auto' : \`\$\{height\}px\`,`
// or something similar, and replace it.

code = code.replace(
    /height: data\.type === 'reading' \? 'auto' : \`\$\{height\}px\`,/,
    "height: (data.type === 'reading' || data.type === 'blank') ? (measuredHeight ? `${Math.max(height, measuredHeight)}px` : 'auto') : `${height}px`,"
);

// We should wrap the inner content with the ref.
code = code.replace(
    "{renderCard()}",
    `<div ref={innerRef} className="w-full h-full flex flex-col">
          {renderCard()}
      </div>`
);

fs.writeFileSync('components/FlashcardCanvas.tsx', code);
console.log('Patched FlashcardCanvas for measurement');
