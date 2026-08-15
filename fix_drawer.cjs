const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf8');

const target1 = `              </div>

              {/* API Key Settings Area */}
              <div className="p-6 bg-slate-50 border-t border-slate-200 shrink-0">`;

const replace1 = `
                  {/* API Key Settings Area - Moved inside scroll to prevent blocking modes */}
                  <div className="mt-8 p-4 bg-slate-100 rounded-xl border border-slate-200">`;

if (code.includes(target1)) {
    code = code.replace(target1, replace1);
    fs.writeFileSync('App.tsx', code);
    console.log("Fixed drawer layout (moved API settings into scroll area)");
} else {
    console.log("Could not find drawer structure");
}
