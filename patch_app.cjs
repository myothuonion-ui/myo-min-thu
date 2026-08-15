const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf8');

// 1. Add ArrowPathIcon import
code = code.replace(
  'CloudArrowDownIcon,',
  'CloudArrowDownIcon,\n    ArrowPathIcon,'
);

// 2. Find the Save Image button and add Regenerate right next to it.
const buttonSection = `<div className="w-full mt-6 flex gap-3">
                        <button
                            onClick={handleGenerate}
                            className="flex-1 flex items-center justify-center gap-2 bg-indigo-100 text-indigo-700 hover:bg-indigo-200 py-4 rounded-2xl font-bold shadow-sm active:scale-95 transition-all"
                        >
                            <ArrowPathIcon className="w-5 h-5" />
                            Regenerate
                        </button>
                        <button
                            onClick={() => handleDownload(captureRef1)}
                            className="flex-1 flex items-center justify-center gap-2 bg-slate-900 text-white py-4 rounded-2xl font-bold shadow-xl active:scale-95 transition-all"
                        >
                            <CloudArrowDownIcon className="w-5 h-5" />
                            Save Image
                        </button>
                    </div>`;

code = code.replace(
  /<button\s+onClick=\{\(\) => handleDownload\(captureRef1\)\}\s+className="w-full mt-6 flex items-center justify-center gap-2 bg-slate-900 text-white py-4 rounded-2xl font-bold shadow-xl active:scale-95 transition-all"\s+>\s+<CloudArrowDownIcon className="w-5 h-5" \/>\s+Save Image\s+<\/button>/g,
  buttonSection
);

fs.writeFileSync('App.tsx', code);
console.log('App.tsx patched successfully');
