const fs = require('fs');
let code = fs.readFileSync('services/geminiService.ts', 'utf8');

// Replace TEXT_MODELS and IMAGE_GEN_MODELS
code = code.replace("const TEXT_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];", "const TEXT_MODELS = ['gemini-2.0-flash', 'gemini-2.0-flash-lite-preview-02-05', 'gemini-1.5-flash'];");
code = code.replace("const IMAGE_GEN_MODELS = ['gemini-2.5-pro', 'gemini-2.0-pro-exp-02-05', 'gemini-1.5-pro'];", "const IMAGE_GEN_MODELS = ['gemini-2.0-pro-exp-02-05', 'gemini-1.5-pro', 'gemini-2.0-flash'];");

const target = `        } catch (error: any) {
            console.warn(\`Gemini model \${model} failed:\`, error.message);
            lastError = error;
            if (error.message && (error.message.includes("429") || error.message.includes("quota"))) {
                continue; 
            }
        }`;

const replace = `        } catch (error: any) {
            console.warn(\`Gemini model \${model} failed:\`, error.message);
            lastError = error;
            continue; // Always try the next model if one fails (e.g. 404 Not Found)
        }`;

code = code.replace(target, replace);
fs.writeFileSync('services/geminiService.ts', code);
console.log('Fixed fallback and models');
