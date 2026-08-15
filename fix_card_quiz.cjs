const fs = require('fs');
const path = './components/CardQuizWord.tsx';
let code = fs.readFileSync(path, 'utf8');

const oldImageFallback = `                 ) : (
                     <div className="w-full h-full bg-slate-100 flex items-center justify-center text-slate-400 text-3xl">
                         No Image
                     </div>
                 )}`;

const newImageFallback = `                 ) : (
                     <div className="w-full h-full bg-red-50/50 flex flex-col items-center justify-center text-center p-8 border-2 border-dashed border-red-200 rounded-xl">
                         <span className="text-red-500 text-6xl mb-4">⚠️</span>
                         <span className="text-red-800 text-3xl font-bold mb-2">Image Generation Skipped</span>
                         <span className="text-red-600 text-2xl">{data.image_error || "No Image Available"}</span>
                     </div>
                 )}`;

code = code.replace(oldImageFallback, newImageFallback);
fs.writeFileSync(path, code);
console.log("Updated CardQuizWord.tsx");
