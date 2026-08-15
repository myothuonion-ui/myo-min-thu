const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf8');

const badStructure = `                  {/* API Key Settings Area - Moved inside scroll to prevent blocking modes */}
                  <div className="mt-8 p-4 bg-slate-100 rounded-xl border border-slate-200">`;

const fixedStructure = `              </div>
              {/* API Key Settings Area */}
              <div className="p-6 bg-slate-50 border-t border-slate-200 shrink-0">`;

if (code.includes(badStructure)) {
    code = code.replace(badStructure, fixedStructure);
    console.log("Reverted structural mistake");
}

// Now let's fix the scroll issue correctly by putting the API settings INSIDE the scroll area cleanly.
// We'll replace the closing div of flex-1 and the opening of API area with just the API area, 
// and add the closing div AFTER the API area.

// Wait, the simplest CSS fix: The drawer panel is `flex flex-col`. 
// The middle is `flex-1 overflow-y-auto`. 
// The API area is `shrink-0`. 
// The problem is the API area is too tall, so flex-1 gets tiny. 
// If we just make the API area `max-h-[30vh] overflow-y-auto` it won't block the cards!
// Or even better, make the whole panel `overflow-y-auto` and remove `flex-1 overflow-y-auto` from the middle!

code = code.replace(
    'className="flex-1 overflow-y-auto p-4 flex flex-col gap-2"',
    'className="p-4 flex flex-col gap-2"'
);

code = code.replace(
    /className=\{\`relative bg-white w-\[85%\] max-w-sm h-full shadow-2xl flex flex-col transform([^`]*)\`\}/,
    'className={`relative bg-white w-[85%] max-w-sm h-full shadow-2xl flex flex-col overflow-y-auto transform$1`}'
);

fs.writeFileSync('App.tsx', code);
console.log("Fixed drawer with pure CSS (overflow-y-auto on panel)");
