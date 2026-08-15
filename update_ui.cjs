const fs = require('fs');
const path = './App.tsx';
let code = fs.readFileSync(path, 'utf8');

const targetSection = `                  {/* Input and Save Button */}
                  <div className="flex gap-2">
                      <div className="flex-1 relative">
                          <input 
                              type={showApiKey ? "text" : "password"}
                              placeholder="Paste Key Here..."
                              value={customApiKey}
                              onChange={handleApiKeyChange}
                              className="w-full p-3 pr-10 rounded-xl border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition-all font-mono"
                          />
                          <button 
                            onClick={() => setShowApiKey(!showApiKey)}
                            className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                          >
                             {showApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                          </button>
                      </div>
                      <button 
                          onClick={saveApiKeyToStorage}
                          className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-indigo-700 active:scale-95 transition-all shadow-md"
                      >
                          Save
                      </button>
                  </div>`;

const newUI = `                  {/* Input and Save Button */}
                  <div className="flex flex-col gap-3">
                      <div className="flex-1 relative">
                          <input 
                              type={showApiKey ? "text" : "password"}
                              placeholder="Gemini API Key (Eyes/Judge)"
                              value={customApiKey}
                              onChange={handleApiKeyChange}
                              className="w-full p-3 pr-10 rounded-xl border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition-all font-mono"
                          />
                          <button 
                            onClick={() => setShowApiKey(!showApiKey)}
                            className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                          >
                             {showApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                          </button>
                      </div>
                      <div className="flex gap-2">
                          <div className="flex-1 relative">
                              <input 
                                  type={showGlmApiKey ? "text" : "password"}
                                  placeholder="GLM-5.2 Key (Brain) (Optional)"
                                  value={glmApiKey}
                                  onChange={handleGlmApiKeyChange}
                                  className="w-full p-3 pr-10 rounded-xl border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition-all font-mono"
                              />
                              <button 
                                onClick={() => setShowGlmApiKey(!showGlmApiKey)}
                                className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                              >
                                 {showGlmApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                              </button>
                          </div>
                          <button 
                              onClick={saveApiKeyToStorage}
                              className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-indigo-700 active:scale-95 transition-all shadow-md shrink-0"
                          >
                              Save Keys
                          </button>
                      </div>
                  </div>`;

code = code.replace(targetSection, newUI);

fs.writeFileSync(path, code);
console.log("Updated UI!");
