const fs = require('fs');
const path = 'App.tsx';
const D = '$';
let s = fs.readFileSync(path, 'utf8');

const startMarker = '                  {/* --- GLOBAL WATERMARK SETTINGS IN MENU --- */}';
const endMarker = '          </div>\n      </div>\n\n      {/* 3. MAIN CONTENT */}';
const start = s.indexOf(startMarker);
const end = s.indexOf(endMarker, start);
if (start < 0 || end < 0) throw new Error('Settings patch markers not found');

const replacement = `              </div>
          </div>
      </div>

      {/* SETTINGS DRAWER - app shell only; card templates are untouched */}
      <div className={\`fixed inset-0 z-[60] flex justify-end ${D}{isSettingsOpen ? "pointer-events-auto" : "pointer-events-none"}\`}>
          <div className={\`absolute inset-0 bg-black/35 backdrop-blur-sm transition-opacity duration-300 ${D}{isSettingsOpen ? "opacity-100" : "opacity-0"}\`} onClick={() => setIsSettingsOpen(false)} />
          <aside className={\`relative w-[92%] max-w-md h-full bg-white shadow-2xl overflow-y-auto transform transition-transform duration-300 ${D}{isSettingsOpen ? "translate-x-0" : "translate-x-full"}\`}>
              <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-100 px-5 py-4 flex items-center justify-between">
                  <div><h2 className="text-xl font-bold text-slate-900">Settings</h2><p className="text-xs text-slate-500">MT EPS TOPIK v{APP_VERSION}</p></div>
                  <button onClick={() => setIsSettingsOpen(false)} className="p-2 rounded-full bg-slate-100 text-slate-500"><XMarkIcon className="w-5 h-5" /></button>
              </div>

              <div className="p-5 space-y-5">
                  <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                      <div className="flex items-center justify-between mb-4">
                          <div><h3 className="font-bold text-slate-800">Branding</h3><p className="text-xs text-slate-500">Global watermark / logo</p></div>
                          <button onClick={() => globalLogoInputRef.current?.click()} className="text-sm font-bold text-indigo-600">{globalLogo ? 'Change Logo' : 'Upload Logo'}</button>
                          <input type="file" ref={globalLogoInputRef} className="hidden" accept="image/*" onChange={handleGlobalLogoChange} />
                      </div>
                      {globalLogo ? (
                          <div className="space-y-4">
                              <div className="flex items-center gap-3 rounded-xl bg-white border border-slate-200 p-3">
                                  <div className="w-14 h-14 overflow-hidden bg-slate-100 border border-slate-200" style={{ borderRadius: \`${D}{globalLogoSettings.radius}%\` }}>
                                      <img src={\`data:image/png;base64,${D}{globalLogo}\`} alt="Watermark" className="w-full h-full object-cover" />
                                  </div>
                                  <div className="flex-1"><div className="font-semibold text-slate-700">Saved on this device</div><div className="text-xs text-slate-400">It stays after restarting the app.</div></div>
                                  <button onClick={() => setGlobalLogo(null)} className="text-sm font-bold text-rose-500">Remove</button>
                              </div>
                              <div><div className="flex justify-between text-xs text-slate-500 mb-1"><span>Opacity</span><span>{Math.round(globalLogoSettings.opacity * 100)}%</span></div>
                                  <input type="range" min="0.1" max="1" step="0.1" value={globalLogoSettings.opacity} onChange={(e) => setGlobalLogoSettings({ ...globalLogoSettings, opacity: Number(e.target.value) })} className="w-full accent-indigo-600" />
                              </div>
                              <div><div className="flex justify-between text-xs text-slate-500 mb-1"><span>Size</span><span>{globalLogoSettings.scale}x</span></div>
                                  <input type="range" min="0.5" max="2" step="0.1" value={globalLogoSettings.scale} onChange={(e) => setGlobalLogoSettings({ ...globalLogoSettings, scale: Number(e.target.value) })} className="w-full accent-indigo-600" />
                              </div>
                              <div><div className="flex justify-between text-xs text-slate-500 mb-1"><span>Roundness</span><span>{Math.round(globalLogoSettings.radius * 2)}%</span></div>
                                  <input type="range" min="0" max="50" step="1" value={globalLogoSettings.radius} onChange={(e) => setGlobalLogoSettings({ ...globalLogoSettings, radius: Number(e.target.value) })} className="w-full accent-indigo-600" />
                              </div>
                          </div>
                      ) : <p className="text-sm text-slate-400 text-center py-4">No watermark selected</p>}
                  </section>

                  <section className="rounded-2xl border border-slate-200 p-4 space-y-4">
                      <div><h3 className="font-bold text-slate-800 flex items-center gap-2"><KeyIcon className="w-5 h-5" /> API & AI Keys</h3><p className="text-xs text-slate-500 mt-1">Bring your own API keys. No developer keys are bundled.</p></div>
                      <div><label className="text-xs font-bold text-slate-600">Gemini API Key</label>
                          <div className="relative mt-1"><input type={showApiKey ? 'text' : 'password'} value={customApiKey} onChange={handleApiKeyChange} placeholder="Gemini API Key" className="w-full p-3 pr-10 rounded-xl border border-slate-300 font-mono text-sm" />
                              <button onClick={() => setShowApiKey(!showApiKey)} className="absolute right-3 top-3 text-slate-400">{showApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}</button></div>
                      </div>
                      <div><label className="text-xs font-bold text-slate-600">NVIDIA Key (z-ai/glm-5.2) — Optional</label>
                          <div className="relative mt-1"><input type={showGlmApiKey ? 'text' : 'password'} value={glmApiKey} onChange={handleGlmApiKeyChange} placeholder="nvapi-..." className="w-full p-3 pr-10 rounded-xl border border-slate-300 font-mono text-sm" />
                              <button onClick={() => setShowGlmApiKey(!showGlmApiKey)} className="absolute right-3 top-3 text-slate-400">{showGlmApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}</button></div>
                      </div>
                      <div><label className="text-xs font-bold text-slate-600">Cloudflare Account ID</label><input value={cfAccountId} onChange={(e) => setCfAccountId(e.target.value)} placeholder="Account ID" className="w-full mt-1 p-3 rounded-xl border border-slate-300 font-mono text-sm" /></div>
                      <div><label className="text-xs font-bold text-slate-600">Cloudflare API Token</label>
                          <div className="relative mt-1"><input type={showCfApiToken ? 'text' : 'password'} value={cfApiToken} onChange={(e) => setCfApiToken(e.target.value)} placeholder="API Token" className="w-full p-3 pr-10 rounded-xl border border-slate-300 font-mono text-sm" />
                              <button onClick={() => setShowCfApiToken(!showCfApiToken)} className="absolute right-3 top-3 text-slate-400">{showCfApiToken ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}</button></div>
                      </div>
                      <button onClick={saveApiKeyToStorage} className="w-full py-3 rounded-xl bg-indigo-600 text-white font-bold active:scale-[.99]">Save All Keys</button>
                  </section>

                  <section className="rounded-2xl border border-slate-200 p-4">
                      <h3 className="font-bold text-slate-800">Default Export</h3><p className="text-xs text-slate-500 mb-3">You can change this again each time you save.</p>
                      <div className="grid grid-cols-3 gap-2">
                          {([[1, 'Original'], [1.5, 'High'], [2, 'Ultra']] as const).map(([value, label]) => (
                              <button key={label} onClick={() => { setExportScale(value); localStorage.setItem('mt_eps_export_scale', String(value)); }} className={\`py-2 rounded-xl border text-sm font-bold ${D}{exportScale === value ? "border-indigo-500 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-500"}\`}>{label}</button>
                          ))}
                      </div>
                  </section>

                  <section className="rounded-2xl border border-slate-200 p-4">
                      <div className="flex items-center justify-between">
                          <div><h3 className="font-bold text-slate-800">App Updates</h3><p className="text-xs text-slate-500">Current version {APP_VERSION}</p></div>
                          <button onClick={() => void checkForUpdates(true)} disabled={updateChecking} className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold disabled:opacity-50">{updateChecking ? 'Checking…' : 'Check'}</button>
                      </div>
                      {updateInfo && (
                          <div className="mt-4 rounded-xl bg-indigo-50 border border-indigo-100 p-3">
                              <div className="font-bold text-indigo-800">Version {updateInfo.version} available</div>
                              {updateInfo.notes?.length ? <ul className="text-xs text-indigo-700 mt-2 list-disc pl-4 space-y-1">{updateInfo.notes.map((n, i) => <li key={i}>{n}</li>)}</ul> : null}
                              <button onClick={() => void openUpdate()} className="mt-3 w-full py-2.5 rounded-xl bg-indigo-600 text-white font-bold">Download Update</button>
                          </div>
                      )}
                  </section>
              </div>
          </aside>
      </div>

      {/* 3. MAIN CONTENT */}`;

s = s.slice(0, start) + replacement + s.slice(end + endMarker.length);
fs.writeFileSync(path, s);
console.log('Applied MT EPS TOPIK v1.1 settings drawer patch');
