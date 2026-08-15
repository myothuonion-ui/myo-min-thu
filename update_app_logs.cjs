const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf8');

// import LogEntry
code = code.replace(
    "import { generateFlashcardContent } from './services/geminiService';",
    "import { generateFlashcardContent, LogEntry } from './services/geminiService';"
);

// Add logs state
code = code.replace(
    'const [isGenerating, setIsGenerating] = useState(false);',
    'const [isGenerating, setIsGenerating] = useState(false);\n  const [generationLogs, setGenerationLogs] = useState<LogEntry[]>([]);'
);

// Reset logs on generate
code = code.replace(
    'setIsGenerating(true);\n      setError(null);',
    'setIsGenerating(true);\n      setError(null);\n      setGenerationLogs([]);'
);

// Pass onProgress
const targetCall = 'const result = await generateFlashcardContent(input, mode, imageData, motivationHistory, customApiKey.trim(), glmApiKey.trim(), cfAccountId.trim(), cfApiToken.trim());';
const replaceCall = `const result = await generateFlashcardContent(
          input, mode, imageData, motivationHistory, 
          customApiKey.trim(), glmApiKey.trim(), cfAccountId.trim(), cfApiToken.trim(),
          (log) => {
              setGenerationLogs(prev => {
                  const existing = prev.findIndex(l => l.step === log.step);
                  if (existing >= 0) {
                      const newLogs = [...prev];
                      newLogs[existing] = log;
                      return newLogs;
                  }
                  return [...prev, log];
              });
          }
      );`;

code = code.replace(targetCall, replaceCall);

// Render logs UI in the Input Form section (below Generate button)
const targetForm = `{isGenerating ? (
                              <div className="flex items-center justify-center gap-2">
                                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                  <span>Generating...</span>
                              </div>
                          ) : (
                              <div className="flex items-center justify-center gap-2">
                                  <SparklesIcon className="w-5 h-5" />
                                  <span>Generate Flashcard</span>
                              </div>
                          )}
                      </button>
                  </div>`;

const replaceForm = `{isGenerating ? (
                              <div className="flex items-center justify-center gap-2">
                                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                  <span>Generating...</span>
                              </div>
                          ) : (
                              <div className="flex items-center justify-center gap-2">
                                  <SparklesIcon className="w-5 h-5" />
                                  <span>Generate Flashcard</span>
                              </div>
                          )}
                      </button>

                      {/* Execution Logs */}
                      {(isGenerating || generationLogs.length > 0) && (
                          <div className="mt-4 p-4 bg-slate-800 rounded-xl border border-slate-700 text-sm">
                              <h4 className="text-slate-300 font-bold mb-3 flex items-center gap-2">
                                  <SparklesIcon className="w-4 h-4 text-indigo-400" /> 
                                  AI Execution Log
                              </h4>
                              <div className="flex flex-col gap-2">
                                  {generationLogs.map((log, idx) => (
                                      <div key={idx} className="flex items-center justify-between bg-slate-900/50 p-2 rounded-lg border border-slate-700/50">
                                          <div className="flex items-center gap-3">
                                              {log.status === 'running' ? (
                                                  <div className="w-3 h-3 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin"></div>
                                              ) : log.status === 'done' ? (
                                                  <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                                              ) : (
                                                  <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                                              )}
                                              <span className="text-slate-200 font-medium">{log.step}</span>
                                          </div>
                                          <div className="flex items-center gap-2 text-xs">
                                              <span className="px-2 py-1 bg-slate-800 rounded text-slate-400 border border-slate-700">{log.model}</span>
                                              <span className="text-slate-500 font-mono">{log.time}</span>
                                          </div>
                                      </div>
                                  ))}
                              </div>
                          </div>
                      )}
                  </div>`;

code = code.replace(targetForm, replaceForm);

fs.writeFileSync('App.tsx', code);
console.log('Fixed App.tsx logs');
