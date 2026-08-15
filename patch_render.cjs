const fs = require('fs');
const files = [
  'components/CardQuestion.tsx',
  'components/CardSimpleLine.tsx',
  'components/CardExplainLine.tsx'
];

for (const file of files) {
  if (fs.existsSync(file)) {
    let code = fs.readFileSync(file, 'utf8');
    
    // Replace the old renderWithUnderline that uses () with one that supports <u></u>
    const newRenderLogic = `const renderWithUnderline = (text: string, isLightText = false) => {
    if (!text) return null;
    
    // Handle HTML <u> tags
    const parts = text.split(/(<u>.*?<\\/u>)/g);
    
    return (
        <span>
            {parts.map((part, i) => {
                if (part.startsWith('<u>') && part.endsWith('</u>')) {
                    const content = part.slice(3, -4);
                    return (
                        <span key={i} className={\`inline-block border-b-[6px] pb-1 px-1 font-black mx-1 \${isLightText ? 'border-yellow-400 text-yellow-300' : 'border-slate-900 text-slate-900'}\`}>
                            {content}
                        </span>
                    );
                }
                
                // Fallback for old (word) format just in case
                if (part.startsWith('(') && part.endsWith(')')) {
                    const content = part.slice(1, -1);
                    return (
                        <span key={i} className={\`inline-block border-b-[6px] pb-1 px-1 font-black mx-1 \${isLightText ? 'border-yellow-400 text-yellow-300' : 'border-slate-900 text-slate-900'}\`}>
                            {content}
                        </span>
                    );
                }
                
                return <span key={i}>{part}</span>;
            })}
        </span>
    );
  };`;

    code = code.replace(/const renderWithUnderline = \(text: string, isLightText = false\) => \{[\s\S]*?return <span key=\{i\}>\{part\}<\/span>;\n            \}\)\}\n        <\/span>\n    \);\n  \};/m, newRenderLogic);
    
    fs.writeFileSync(file, code);
    console.log('Patched ' + file);
  }
}
