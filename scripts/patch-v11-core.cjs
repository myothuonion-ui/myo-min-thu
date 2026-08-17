const fs = require('fs');
const path = 'App.tsx';
const D = '$';
let s = fs.readFileSync(path, 'utf8');

function mustReplace(find, replace, label) {
  if (!s.includes(find)) throw new Error(`v1.1 patch missing marker: ${label}`);
  s = s.replace(find, replace);
}
function replaceBetween(startMarker, endMarker, replacement, label) {
  const start = s.indexOf(startMarker);
  const end = s.indexOf(endMarker, start);
  if (start < 0 || end < 0) throw new Error(`v1.1 patch missing range: ${label}`);
  s = s.slice(0, start) + replacement + s.slice(end);
}

mustReplace(
  "import React, { useState, useRef, useLayoutEffect, useEffect } from 'react';",
  "import React, { useState, useRef, useLayoutEffect, useEffect } from 'react';\nimport { Capacitor, registerPlugin } from '@capacitor/core';\nimport { Browser } from '@capacitor/browser';",
  'react imports'
);
if (!s.includes("from './services/keyStore'")) {
  mustReplace(
    "import { generateFlashcardContent, LogEntry } from './services/geminiService';",
    "import { generateFlashcardContent, LogEntry } from './services/geminiService';\nimport { loadApiKeys, saveApiKeys } from './services/keyStore';",
    'key store import'
  );
}
mustReplace('    PaintBrushIcon\n} from', '    PaintBrushIcon,\n    Cog6ToothIcon\n} from', 'settings icon');

mustReplace(
`declare global {
  interface Window {
    html2canvas: (element: HTMLElement, options?: any) => Promise<HTMLCanvasElement>;
  }
}
`,
`declare global {
  interface Window {
    html2canvas: (element: HTMLElement, options?: any) => Promise<HTMLCanvasElement>;
  }
}

interface MediaSavePlugin {
  saveImage(options: { base64: string; fileName: string; mimeType: string }): Promise<{ path?: string; uri?: string }>;
}

const MediaSave = registerPlugin<MediaSavePlugin>('MediaSave');
const APP_VERSION = '1.1.0';
const UPDATE_MANIFEST_URL = 'https://raw.githubusercontent.com/myothuonion-ui/mt-eps-topik-releases/main/version.json';
type ExportScale = 1 | 1.5 | 2;
type ExportFormat = 'png' | 'jpg';
type UpdateInfo = { version: string; notes?: string[]; androidUrl?: string; windowsUrl?: string };
`, 'native/update declarations');

s = s.replace("  const [showApiSettings, setShowApiSettings] = useState(false);\n", '');
mustReplace(
  "  const [isMenuOpen, setIsMenuOpen] = useState(false);",
`  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  const [exportScale, setExportScale] = useState<ExportScale>(1.5);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [lastSavedPath, setLastSavedPath] = useState('');
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const watermarkStorageReady = useRef(false);`, 'app states');

replaceBetween(
  '  // --- INIT: Load API Key ---',
  '  // --- EFFECT: Clear File on Mode Change ---',
`  // --- INIT: Load BYOK API keys ---
  useEffect(() => {
    let active = true;
    loadApiKeys().then((keys) => {
      if (!active) return;
      setCustomApiKey(keys.gemini);
      setGlmApiKey(keys.glm);
      setCfAccountId(keys.cfAccountId);
      setCfApiToken(keys.cfToken);
    });
    return () => { active = false; };
  }, []);

  // --- INIT: Persistent watermark, export preferences, daily update check ---
  useEffect(() => {
    try {
      const savedLogo = localStorage.getItem('mt_eps_global_logo');
      const savedSettings = localStorage.getItem('mt_eps_global_logo_settings');
      const savedScale = Number(localStorage.getItem('mt_eps_export_scale'));
      const savedFormat = localStorage.getItem('mt_eps_export_format');
      if (savedLogo) setGlobalLogo(savedLogo);
      if (savedSettings) setGlobalLogoSettings(prev => ({ ...prev, ...JSON.parse(savedSettings) }));
      if (savedScale === 1 || savedScale === 1.5 || savedScale === 2) setExportScale(savedScale as ExportScale);
      if (savedFormat === 'png' || savedFormat === 'jpg') setExportFormat(savedFormat as ExportFormat);
    } catch (e) { console.warn('Could not restore app settings', e); }
    watermarkStorageReady.current = true;
  }, []);

  useEffect(() => {
    if (!watermarkStorageReady.current) return;
    try {
      if (globalLogo) localStorage.setItem('mt_eps_global_logo', globalLogo);
      else localStorage.removeItem('mt_eps_global_logo');
      localStorage.setItem('mt_eps_global_logo_settings', JSON.stringify(globalLogoSettings));
    } catch (e) { console.warn('Could not persist watermark settings', e); }
  }, [globalLogo, globalLogoSettings]);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem('mt_eps_update_last_check') === today) return;
    localStorage.setItem('mt_eps_update_last_check', today);
    const timer = window.setTimeout(() => { void checkForUpdates(false); }, 1200);
    return () => window.clearTimeout(timer);
  }, []);

`, 'initialization');

replaceBetween(
  '  // Save to storage on button click',
  '  // --- GLOBAL WATERMARK HANDLERS ---',
`  // Save BYOK credentials on this device.
  const saveApiKeyToStorage = async () => {
      const trimmed = customApiKey.trim();
      const trimmedGlm = glmApiKey.trim();
      const trimmedCfAcc = cfAccountId.trim();
      const trimmedCfTok = cfApiToken.trim();
      setCustomApiKey(trimmed); setGlmApiKey(trimmedGlm); setCfAccountId(trimmedCfAcc); setCfApiToken(trimmedCfTok);
      await saveApiKeys({ gemini: trimmed, glm: trimmedGlm, cfAccountId: trimmedCfAcc, cfToken: trimmedCfTok });
      alert('Your own API keys were saved on this device.');
  };
  
`, 'save keys');

const downloadStart = '  // --- DOWNLOAD LOGIC ---';
const returnMarker = '\n  return (';
const dStart = s.indexOf(downloadStart);
const dEnd = s.indexOf(returnMarker, dStart);
if (dStart < 0 || dEnd < 0) throw new Error('v1.1 patch missing download block');
s = s.slice(0, dStart) + `  const compareVersions = (a: string, b: string) => {
    const pa = a.split('.').map(v => Number(v) || 0); const pb = b.split('.').map(v => Number(v) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const diff = (pa[i] || 0) - (pb[i] || 0); if (diff !== 0) return diff; }
    return 0;
  };

  const checkForUpdates = async (manual = true) => {
    setUpdateChecking(true);
    try {
      const response = await fetch(\`${D}{UPDATE_MANIFEST_URL}?t=${D}{Date.now()}\`, { cache: 'no-store' });
      if (!response.ok) throw new Error(\`Update server returned ${D}{response.status}\`);
      const manifest = await response.json() as UpdateInfo;
      if (!manifest.version) throw new Error('Invalid update manifest');
      if (compareVersions(manifest.version, APP_VERSION) > 0) setUpdateInfo(manifest);
      else { setUpdateInfo(null); if (manual) alert(\`MT EPS TOPIK ${D}{APP_VERSION} is up to date.\`); }
    } catch (e) { console.warn('Update check failed', e); if (manual) alert('Could not check for updates. Please try again later.'); }
    finally { setUpdateChecking(false); }
  };

  const openUpdate = async () => {
    if (!updateInfo) return;
    const url = Capacitor.getPlatform() === 'android' ? updateInfo.androidUrl : (updateInfo.windowsUrl || updateInfo.androidUrl);
    if (!url) { alert('The download link is not available yet.'); return; }
    try {
      if (window.mtDesktop?.openExternal) await window.mtDesktop.openExternal(url);
      else if (Capacitor.isNativePlatform()) await Browser.open({ url });
      else window.open(url, '_blank', 'noopener,noreferrer');
    } catch { window.open(url, '_blank', 'noopener,noreferrer'); }
  };

  // --- DOWNLOAD LOGIC ---
  const handleDownload = async (targetRef: React.RefObject<HTMLDivElement | null>, scaleOverride = exportScale, formatOverride = exportFormat) => {
    if (!targetRef.current || !window.html2canvas) return;
    try {
      let captureBg = null;
      if (mode === 'reading' || mode === 'blank' || mode === 'grammar' || mode === 'traditional' || mode === 'grammar_comparison') captureBg = '#cceac1';
      else if (mode === 'image_enhance' || mode === 'simple_line' || mode === 'quiz_word' || mode === 'vocab' || mode === 'multi_meaning' || mode === 'explain_line') captureBg = '#ffffff';
      else if (mode === 'line') captureBg = '#f1f5f9';
      const fileType = formatOverride === 'jpg' ? 'image/jpeg' : 'image/png';
      const fileName = \`MT-EPS-TOPIK-${D}{mode}-${D}{Date.now()}.${D}{formatOverride}\`;
      const canvas = await window.html2canvas(targetRef.current, { scale: scaleOverride, backgroundColor: captureBg, useCORS: true, allowTaint: true, logging: false });
      const dataUrl = canvas.toDataURL(fileType, formatOverride === 'jpg' ? 0.92 : undefined);
      if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
        const result = await MediaSave.saveImage({ base64: dataUrl.split(',')[1], fileName, mimeType: fileType });
        const savedPath = result.path || \`Pictures/MT EPS TOPIK/${D}{fileName}\`;
        setLastSavedPath(savedPath); alert('Image saved successfully.\n' + savedPath);
      } else {
        const link = document.createElement('a'); link.download = fileName; link.href = dataUrl; document.body.appendChild(link); link.click(); link.remove(); setLastSavedPath(fileName);
      }
      localStorage.setItem('mt_eps_export_scale', String(scaleOverride)); localStorage.setItem('mt_eps_export_format', formatOverride); setIsSaveDialogOpen(false);
    } catch (err: any) { console.warn(err); alert('Save failed' + (err?.message ? ': ' + err.message : '. Please try again.')); }
  };
` + s.slice(dEnd);

mustReplace('          <div className="w-8"></div> {/* Spacer for center alignment */}', `          <button onClick={() => setIsSettingsOpen(true)} aria-label="Open settings" className="p-2 hover:bg-gray-100 rounded-xl active:scale-95 transition-all text-slate-700">
             <Cog6ToothIcon className="w-6 h-6" />
          </button>`, 'top settings button');

s = s.replace('onClick={() => handleDownload(captureRef1)}', 'onClick={() => setIsSaveDialogOpen(true)}');
s = s.replace('onClick={() => setIsMenuOpen(true)}\n                            className="mt-1 text-xs', 'onClick={() => setIsSettingsOpen(true)}\n                            className="mt-1 text-xs');

mustReplace(
`      <div className="max-w-md mx-auto px-4 py-6 flex flex-col gap-6">

            {/* INPUT SECTION */}`,
`      <div className="max-w-md mx-auto px-4 py-6 flex flex-col gap-6">

            {updateInfo && (
                <button onClick={() => setIsSettingsOpen(true)} className="w-full text-left rounded-2xl border border-indigo-100 bg-indigo-50 px-4 py-3 flex items-center justify-between gap-3">
                    <div><div className="font-bold text-indigo-800">Update {updateInfo.version} available</div><div className="text-xs text-indigo-600">Tap to view and download</div></div>
                    <span className="text-indigo-500 text-xl">→</span>
                </button>
            )}

            {/* INPUT SECTION */}`, 'update banner');

mustReplace(
'      {/* HIDDEN CAPTURE ZONE: OFF-SCREEN TO PREVENT WHITISH/FADED DOWNLOADS */}',
`      {isSaveDialogOpen && (
          <div className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-4" onClick={() => setIsSaveDialogOpen(false)}>
              <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-between mb-4">
                      <div><h3 className="text-lg font-bold text-slate-900">Save Card</h3><p className="text-xs text-slate-500">Choose output resolution and format.</p></div>
                      <button onClick={() => setIsSaveDialogOpen(false)} className="p-2 bg-slate-100 rounded-full text-slate-500"><XMarkIcon className="w-5 h-5" /></button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mb-4">
                      {([[1, 'Original', '1×'], [1.5, 'High', '1.5×'], [2, 'Ultra', '2×']] as const).map(([value, label, sub]) => (
                          <button key={label} onClick={() => setExportScale(value)} className={\`rounded-2xl border p-3 text-center ${D}{exportScale === value ? "border-indigo-500 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-600"}\`}>
                              <div className="font-bold">{label}</div><div className="text-xs opacity-60">{sub}</div>
                          </button>
                      ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2 mb-5">
                      {(['png', 'jpg'] as const).map((fmt) => (
                          <button key={fmt} onClick={() => setExportFormat(fmt)} className={\`py-3 rounded-xl border font-bold uppercase ${D}{exportFormat === fmt ? "border-indigo-500 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-500"}\`}>{fmt}</button>
                      ))}
                  </div>
                  <button onClick={() => void handleDownload(captureRef1)} className="w-full py-4 rounded-2xl bg-slate-900 text-white font-bold flex items-center justify-center gap-2"><CloudArrowDownIcon className="w-5 h-5" /> Save Image</button>
                  {lastSavedPath ? <p className="mt-3 text-[11px] text-center text-slate-400 truncate">Last saved: {lastSavedPath}</p> : null}
              </div>
          </div>
      )}

      {/* HIDDEN CAPTURE ZONE: OFF-SCREEN TO PREVENT WHITISH/FADED DOWNLOADS */}`, 'save dialog');

fs.writeFileSync(path, s);
console.log('Applied MT EPS TOPIK v1.1 core patch');
