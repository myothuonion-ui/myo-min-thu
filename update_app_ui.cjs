const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf8');

const oldApiSection = `<div className="flex items-center gap-2 mb-3 text-slate-700">
                      <KeyIcon className="w-5 h-5" />
                      <span className="font-bold text-sm uppercase">Custom API Key</span>
                  </div>
                  
                  {/* Input and Save Button */}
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
                  </div>
                  
                  <p className="text-xs text-slate-500 mt-2">
                      Please remove spaces. Get key from <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-indigo-600 underline">Google AI Studio</a>.
                  </p>`;

const newApiSection = `<div className="flex items-center gap-2 mb-3 text-slate-700">
                      <KeyIcon className="w-5 h-5" />
                      <span className="font-bold text-sm uppercase">API Settings & Keys</span>
                  </div>
                  
                  <div className="flex flex-col gap-4">
                      {/* Gemini */}
                      <div className="flex flex-col gap-1">
                          <label className="text-xs font-bold text-slate-600">Gemini API Key (Text & Logic)</label>
                          <div className="relative">
                              <input 
                                  type={showApiKey ? "text" : "password"}
                                  placeholder="Gemini API Key"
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
                          <p className="text-[10px] text-slate-500">Required for text generation (vocab, grammar, translation).</p>
                      </div>

                      {/* GLM-5.2 */}
                      <div className="flex flex-col gap-1">
                          <label className="text-xs font-bold text-slate-600">GLM-5.2 Key [Optional]</label>
                          <div className="relative">
                              <input 
                                  type={showGlmApiKey ? "text" : "password"}
                                  placeholder="GLM-5.2 Key"
                                  value={glmApiKey}
                                  onChange={(e) => setGlmApiKey(e.target.value)}
                                  className="w-full p-3 pr-10 rounded-xl border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition-all font-mono"
                              />
                              <button 
                                onClick={() => setShowGlmApiKey(!showGlmApiKey)}
                                className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                              >
                                 {showGlmApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                              </button>
                          </div>
                      </div>

                      {/* Cloudflare */}
                      <div className="flex flex-col gap-1 mt-2 border-t pt-3">
                          <label className="text-xs font-bold text-slate-600">Cloudflare Account ID (Image Gen)</label>
                          <input 
                              type="text"
                              value={cfAccountId}
                              onChange={(e) => setCfAccountId(e.target.value)}
                              placeholder="Account ID"
                              className="w-full p-3 rounded-xl border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition-all font-mono"
                          />
                      </div>
                      <div className="flex flex-col gap-1">
                          <label className="text-xs font-bold text-slate-600">Cloudflare API Token (Image Gen)</label>
                          <div className="relative">
                              <input 
                                  type={showCfApiToken ? "text" : "password"}
                                  value={cfApiToken}
                                  onChange={(e) => setCfApiToken(e.target.value)}
                                  placeholder="API Token"
                                  className="w-full p-3 pr-10 rounded-xl border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition-all font-mono"
                              />
                              <button 
                                onClick={() => setShowCfApiToken(!showCfApiToken)}
                                className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                              >
                                 {showCfApiToken ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                              </button>
                          </div>
                          <p className="text-[10px] text-slate-500">Required for Visual Word Quiz & Image Remaster (Flux-2 model).</p>
                      </div>
                      
                      <button 
                          onClick={saveApiKeyToStorage}
                          className="mt-2 bg-indigo-600 text-white px-4 py-3 rounded-xl font-bold text-sm hover:bg-indigo-700 active:scale-95 transition-all shadow-md"
                      >
                          Save All Keys
                      </button>
                  </div>`;

if (code.includes(oldApiSection)) {
    code = code.replace(oldApiSection, newApiSection);
    fs.writeFileSync('App.tsx', code);
    console.log("Updated UI!");
} else {
    console.log("Could not find old UI section!");
}
