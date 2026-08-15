const fs = require('fs');
let code = fs.readFileSync('services/geminiService.ts', 'utf8');

// Find the section where we do normalization and append the history constraint if needed
const target = `const normParts = [
            { text: \`Clean up and normalize the following input. If it contains noisy text, fix it. Extract the core meaning or question. Output only the normalized text.\\n\\nInput: \${finalPrompt}\` }
        ];`;

const replace = `let historyConstraint = "";
        if (mode === 'motivation' && motivationHistory && motivationHistory.length > 0) {
            historyConstraint = \`\\n\\nIMPORTANT: Do NOT generate any quotes similar to these past quotes: \${motivationHistory.join(' | ')}\`;
        }
        const normParts = [
            { text: \`Clean up and normalize the following input. If it contains noisy text, fix it. Extract the core meaning or question. Output only the normalized text.\\n\\nInput: \${finalPrompt}\${historyConstraint}\` }
        ];`;

code = code.replace(target, replace);
fs.writeFileSync('services/geminiService.ts', code);
console.log('Fixed motivation history');
