import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircleIcon,
  Cog6ToothIcon,
  EyeIcon,
  EyeSlashIcon,
  KeyIcon,
  PhotoIcon,
  UserCircleIcon,
  XMarkIcon,
} from '@heroicons/react/24/solid';
import { getContentBankStatus, type ContentBankStatus } from '../services/contentBankService';
import {
  getCachedAdminEmail,
  signInContentAdmin,
  signOutContentAdmin,
  signUpContentAdmin,
} from '../services/supabaseAdminAuthService';

const WATERMARK_LOGO_KEY = 'global_watermark_logo';
const WATERMARK_SETTINGS_KEY = 'global_watermark_settings';

type WatermarkSettings = {
  opacity: number;
  scale: number;
  radius: number;
};

const defaultWatermarkSettings: WatermarkSettings = {
  opacity: 0.2,
  scale: 1,
  radius: 50,
};

export const AppSettingsPanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<'account' | 'api' | 'watermark'>('account');
  const [status, setStatus] = useState<ContentBankStatus | null>(null);
  const [email, setEmail] = useState(getCachedAdminEmail() || '');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [geminiKey, setGeminiKey] = useState('');
  const [glmKey, setGlmKey] = useState('');
  const [cfAccountId, setCfAccountId] = useState('');
  const [cfToken, setCfToken] = useState('');
  const [showGemini, setShowGemini] = useState(false);
  const [showGlm, setShowGlm] = useState(false);
  const [showCfToken, setShowCfToken] = useState(false);

  const [logo, setLogo] = useState<string | null>(null);
  const [watermark, setWatermark] = useState<WatermarkSettings>(defaultWatermarkSettings);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const next = await getContentBankStatus();
      setStatus(next);
      if (next.email) setEmail(next.email);
    } catch {
      setStatus(null);
    }
  }, []);

  const loadLocalSettings = useCallback(() => {
    setGeminiKey(localStorage.getItem('user_gemini_api_key') || '');
    setGlmKey(localStorage.getItem('user_glm_api_key') || '');
    setCfAccountId(localStorage.getItem('user_cf_account_id') || '');
    setCfToken(localStorage.getItem('user_cf_api_token') || '');
    setLogo(localStorage.getItem(WATERMARK_LOGO_KEY));
    try {
      const raw = localStorage.getItem(WATERMARK_SETTINGS_KEY);
      if (raw) setWatermark({ ...defaultWatermarkSettings, ...JSON.parse(raw) });
    } catch {
      setWatermark(defaultWatermarkSettings);
    }
  }, []);

  useEffect(() => {
    loadLocalSettings();
    refreshStatus();

    const openSettings = (event: Event) => {
      const requested = (event as CustomEvent<string>).detail;
      if (requested === 'api' || requested === 'watermark' || requested === 'account') setSection(requested);
      else setSection('account');
      loadLocalSettings();
      refreshStatus();
      setOpen(true);
    };

    window.addEventListener('topik:open-settings', openSettings as EventListener);
    return () => window.removeEventListener('topik:open-settings', openSettings as EventListener);
  }, [loadLocalSettings, refreshStatus]);

  const accountLabel = useMemo(() => {
    if (status?.authorized) return 'Admin connected';
    if (status?.authenticated) return 'Signed in, not authorized';
    return 'Not signed in';
  }, [status]);

  const notifySettingsChanged = () => {
    window.dispatchEvent(new CustomEvent('topik:settings-updated'));
  };

  const saveApiSettings = () => {
    localStorage.setItem('user_gemini_api_key', geminiKey.trim());
    localStorage.setItem('user_glm_api_key', glmKey.trim());
    localStorage.setItem('user_cf_account_id', cfAccountId.trim());
    localStorage.setItem('user_cf_api_token', cfToken.trim());
    notifySettingsChanged();
    setMessage('API settings saved.');
  };

  const saveWatermark = () => {
    if (logo) localStorage.setItem(WATERMARK_LOGO_KEY, logo);
    else localStorage.removeItem(WATERMARK_LOGO_KEY);
    localStorage.setItem(WATERMARK_SETTINGS_KEY, JSON.stringify(watermark));
    notifySettingsChanged();
    setMessage('Watermark settings saved.');
  };

  const handleLogo = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      setLogo(base64 || null);
    };
    reader.readAsDataURL(file);
  };

  const handleSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setMessage(null);
    try {
      await signInContentAdmin(email, password);
      setPassword('');
      await refreshStatus();
      window.dispatchEvent(new CustomEvent('topik:admin-auth-changed'));
      setMessage('Admin account connected.');
    } catch (error: any) {
      setMessage(error?.message || 'Sign in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignUp = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setMessage(null);
    try {
      const result = await signUpContentAdmin(email, password);
      setPassword('');
      if (result.needsEmailConfirmation) {
        setMessage('Account created. Confirm the email, then come back and Sign In.');
      } else {
        await refreshStatus();
        window.dispatchEvent(new CustomEvent('topik:admin-auth-changed'));
        setMessage('Account created and connected.');
      }
    } catch (error: any) {
      setMessage(error?.message || 'Sign up failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = () => {
    signOutContentAdmin();
    setStatus((current) => current ? { ...current, authenticated: false, authorized: false, email: undefined } : current);
    window.dispatchEvent(new CustomEvent('topik:admin-auth-changed'));
    setMessage('Signed out.');
  };

  const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

  return (
    <>
      <button
        type="button"
        aria-label="Settings"
        onClick={() => {
          loadLocalSettings();
          refreshStatus();
          setOpen(true);
        }}
        className="fixed right-4 top-3 z-[60] flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-lg transition hover:bg-slate-50 active:scale-95"
      >
        <Cog6ToothIcon className="h-6 w-6" />
      </button>

      {open && (
        <div className="fixed inset-0 z-[90] flex justify-end bg-slate-950/45 backdrop-blur-sm">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white shadow-2xl">
            <div className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xl font-black text-slate-900">Settings</div>
                  <div className="text-xs font-semibold text-slate-500">Account, API keys and watermark</div>
                </div>
                <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-600">
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1">
                {([
                  ['account', 'Account', UserCircleIcon],
                  ['api', 'API Keys', KeyIcon],
                  ['watermark', 'Watermark', PhotoIcon],
                ] as const).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { setSection(id); setMessage(null); }}
                    className={`flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-extrabold ${section === id ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}
                  >
                    <Icon className="h-4 w-4" /> {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-5">
              {section === 'account' && (
                <div>
                  <div className={`mb-4 rounded-2xl border p-4 ${status?.authorized ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}>
                    <div className="flex items-center gap-2">
                      {status?.authorized && <CheckCircleIcon className="h-5 w-5 text-emerald-600" />}
                      <div className="font-black text-slate-900">{accountLabel}</div>
                    </div>
                    {status?.email && <div className="mt-1 break-all text-xs font-semibold text-slate-600">{status.email}</div>}
                    {status?.authorized && (
                      <button type="button" onClick={handleSignOut} className="mt-3 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-extrabold text-emerald-700">Sign Out</button>
                    )}
                  </div>

                  {!status?.authorized && (
                    <div className="space-y-3">
                      <div>
                        <label className="mb-1 block text-xs font-extrabold text-slate-600">Admin email</label>
                        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="your@email.com" className={inputClass} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-extrabold text-slate-600">Password</label>
                        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="Minimum 8 characters" className={inputClass} />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={handleSignIn} disabled={authBusy} className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50">Sign In</button>
                        <button type="button" onClick={handleSignUp} disabled={authBusy} className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-extrabold text-slate-700 disabled:opacity-50">First-time Sign Up</button>
                      </div>
                      <div className="rounded-xl bg-indigo-50 p-3 text-xs font-semibold leading-relaxed text-indigo-800">
                        Use the admin email that is allowed in the EPS Content Bank. Your password stays in Supabase Auth and is never stored in GitHub.
                      </div>
                    </div>
                  )}
                </div>
              )}

              {section === 'api' && (
                <div className="space-y-4">
                  <SecretField label="Gemini API Key" value={geminiKey} onChange={setGeminiKey} visible={showGemini} onToggle={() => setShowGemini((v) => !v)} placeholder="Gemini API key" />
                  <SecretField label="NVIDIA / GLM-5.2 Key" value={glmKey} onChange={setGlmKey} visible={showGlm} onToggle={() => setShowGlm((v) => !v)} placeholder="nvapi-..." />
                  <div>
                    <label className="mb-1 block text-xs font-extrabold text-slate-600">Cloudflare Account ID</label>
                    <input value={cfAccountId} onChange={(e) => setCfAccountId(e.target.value)} placeholder="Account ID" className={inputClass} />
                  </div>
                  <SecretField label="Cloudflare API Token" value={cfToken} onChange={setCfToken} visible={showCfToken} onToggle={() => setShowCfToken((v) => !v)} placeholder="API token" />
                  <button type="button" onClick={saveApiSettings} className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-extrabold text-white">Save API Settings</button>
                  <div className="rounded-xl bg-amber-50 p-3 text-xs font-semibold leading-relaxed text-amber-800">
                    These provider keys stay in this app's local storage on this device. Supabase secret keys are not stored here.
                  </div>
                </div>
              )}

              {section === 'watermark' && (
                <div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center gap-4">
                      <div className="flex h-20 w-20 items-center justify-center overflow-hidden border border-slate-200 bg-white" style={{ borderRadius: `${watermark.radius}%` }}>
                        {logo ? <img src={`data:image/png;base64,${logo}`} className="h-full w-full object-cover" alt="Watermark" /> : <PhotoIcon className="h-8 w-8 text-slate-300" />}
                      </div>
                      <div className="flex-1">
                        <button type="button" onClick={() => logoInputRef.current?.click()} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-extrabold text-white">{logo ? 'Change Image' : 'Add Image'}</button>
                        {logo && <button type="button" onClick={() => setLogo(null)} className="mt-2 w-full rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-extrabold text-rose-600">Remove</button>}
                        <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleLogo(e.target.files?.[0])} />
                      </div>
                    </div>
                  </div>

                  <RangeRow label="Opacity" value={watermark.opacity} min={0.1} max={1} step={0.1} display={`${Math.round(watermark.opacity * 100)}%`} onChange={(value) => setWatermark((w) => ({ ...w, opacity: value }))} />
                  <RangeRow label="Size" value={watermark.scale} min={0.5} max={2} step={0.1} display={`${watermark.scale.toFixed(1)}x`} onChange={(value) => setWatermark((w) => ({ ...w, scale: value }))} />
                  <RangeRow label="Roundness" value={watermark.radius} min={0} max={50} step={1} display={`${Math.round(watermark.radius * 2)}%`} onChange={(value) => setWatermark((w) => ({ ...w, radius: value }))} />

                  <button type="button" onClick={saveWatermark} className="mt-4 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-extrabold text-white">Save Watermark</button>
                </div>
              )}

              {message && (
                <div className={`mt-5 rounded-xl p-3 text-sm font-bold ${message.toLowerCase().includes('fail') || message.toLowerCase().includes('error') ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                  {message}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

const SecretField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggle: () => void;
  placeholder: string;
}> = ({ label, value, onChange, visible, onToggle, placeholder }) => (
  <div>
    <label className="mb-1 block text-xs font-extrabold text-slate-600">{label}</label>
    <div className="relative">
      <input type={visible ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 pr-11 text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
      <button type="button" onClick={onToggle} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
        {visible ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
      </button>
    </div>
  </div>
);

const RangeRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}> = ({ label, value, min, max, step, display, onChange }) => (
  <div className="mt-4">
    <div className="mb-1 flex justify-between text-xs font-bold text-slate-600"><span>{label}</span><span>{display}</span></div>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-indigo-600" />
  </div>
);
