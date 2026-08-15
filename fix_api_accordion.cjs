const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf8');

// Add a state for accordion
if (!code.includes('showApiSettings')) {
    code = code.replace(
        "const [showCfApiToken, setShowCfApiToken] = useState(false);",
        "const [showCfApiToken, setShowCfApiToken] = useState(false);\n  const [showApiSettings, setShowApiSettings] = useState(false);"
    );
}

// Wrap the API settings body
const targetOld = `<div className="flex items-center gap-2 mb-3 text-slate-700">
                      <KeyIcon className="w-5 h-5" />
                      <span className="font-bold text-sm uppercase">API Settings & Keys</span>
                  </div>
                  
                  <div className="flex flex-col gap-4">`;

const replaceNew = `<button 
                      onClick={() => setShowApiSettings(!showApiSettings)}
                      className="w-full flex items-center justify-between mb-3 text-slate-700 hover:text-indigo-600 transition-colors"
                  >
                      <div className="flex items-center gap-2">
                          <KeyIcon className="w-5 h-5" />
                          <span className="font-bold text-sm uppercase">API Settings & Keys</span>
                      </div>
                      <span className="text-xl leading-none">{showApiSettings ? '−' : '+'}</span>
                  </button>
                  
                  {showApiSettings && (
                  <div className="flex flex-col gap-4">`;

// And close the bracket after the form
const targetClose = `Save All Keys
                      </button>
                  </div>
              </div>
          </div>
      </div>`;

const replaceClose = `Save All Keys
                      </button>
                  </div>
                  )}
              </div>
          </div>
      </div>`;

if (code.includes(targetOld) && code.includes(targetClose)) {
    code = code.replace(targetOld, replaceNew);
    code = code.replace(targetClose, replaceClose);
    fs.writeFileSync('App.tsx', code);
    console.log("Made API Settings collapsible");
} else {
    console.log("Could not find targets for accordion");
}
