import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowPathIcon,
  CheckCircleIcon,
  Cog6ToothIcon,
  EyeIcon,
  EyeSlashIcon,
  KeyIcon,
  PhotoIcon,
  UserCircleIcon,
  SpeakerWaveIcon,
  PlayIcon,
  StopIcon,
  TrashIcon,
  XMarkIcon,
  PaperAirplaneIcon,
} from '@heroicons/react/24/solid';
import { getContentBankStatus, type ContentBankStatus } from '../services/contentBankService';
import {
  getCachedAdminEmail,
  signInContentAdmin,
  signOutContentAdmin,
} from '../services/supabaseAdminAuthService';
import {
  getProviderSettings,
  getWatermarkSettings,
  saveProviderSettings,
  saveWatermarkSettings,
  getListeningVoiceSettings,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_NVIDIA_MODEL,
  NVIDIA_API_BASE_URL,
  saveListeningVoiceSettings,
  type ActiveProviderMode,
  type ExtraProviderConfig,
  type ExtraProviderId,
  type ListeningVoiceSettings,
  type QaProviderMode,
  type WatermarkSettings,
} from '../services/appSettingsService';
import {
  EXTRA_PROVIDER_IDS,
  PROVIDER_META,
  type AiProviderId,
} from '../supabase/functions/_shared/ai-providers';
import { fetchLatestProviderModels, testProviderConnection } from '../services/providerChatService';
import { generateListeningVoiceSample } from '../services/listeningService';
import { ADVANCED_NVIDIA_SERVICES, groupNvidiaModels, RECOMMENDED_NVIDIA_MODELS } from '../services/nvidiaModelCatalog';
import { StudioSelect, type StudioSelectOption } from './StudioSelect';
import { TelegramAutomationPanel } from './TelegramAutomationPanel';

const defaultWatermarkSettings: Omit<WatermarkSettings, 'logo'> = {
  opacity: 0.2,
  scale: 1,
  radius: 50,
};

const ttsVoices = [
  ['Kore', 'Firm'], ['Charon', 'Informative'], ['Puck', 'Upbeat'], ['Zephyr', 'Bright'],
  ['Leda', 'Youthful'], ['Aoede', 'Breezy'], ['Iapetus', 'Clear'], ['Algieba', 'Smooth'],
  ['Gacrux', 'Mature'], ['Achird', 'Friendly'], ['Vindemiatrix', 'Gentle'], ['Sulafat', 'Warm'],
] as const;

type ApiProviderTab = AiProviderId | 'cloudflare';

const API_PROVIDER_TABS: Array<{ id: ApiProviderTab; label: string }> = [
  { id: 'gemini', label: 'Gemini' },
  { id: 'nvidia', label: 'NVIDIA' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'deepseek', label: 'DeepSeek' },
  { id: 'groq', label: 'Groq' },
  { id: 'anthropic', label: 'Anthropic' },
  { id: 'custom', label: 'Custom' },
  { id: 'cloudflare', label: 'Cloudflare' },
];

export const AppSettingsPanel: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<'account' | 'api' | 'audio' | 'watermark' | 'telegram'>('account');
  const [apiTab, setApiTab] = useState<ApiProviderTab>('gemini');
  const [status, setStatus] = useState<ContentBankStatus | null>(null);
  const [email, setEmail] = useState(getCachedAdminEmail() || '');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [activeProvider, setActiveProvider] = useState<ActiveProviderMode>('auto');
  const [qaProvider, setQaProvider] = useState<QaProviderMode>('same');

  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(DEFAULT_GEMINI_MODEL);
  const [geminiModels, setGeminiModels] = useState<string[]>([...PROVIDER_META.gemini.curatedModels]);
  const [geminiModelsBusy, setGeminiModelsBusy] = useState(false);
  const [geminiTestBusy, setGeminiTestBusy] = useState(false);

  const [glmKey, setGlmKey] = useState('');
  const [nvidiaModel, setNvidiaModel] = useState(DEFAULT_NVIDIA_MODEL);
  const [nvidiaModels, setNvidiaModels] = useState<string[]>(RECOMMENDED_NVIDIA_MODELS.map((model) => model.id));
  const [nvidiaModelsBusy, setNvidiaModelsBusy] = useState(false);
  const [nvidiaTestBusy, setNvidiaTestBusy] = useState(false);

  const [extraProviders, setExtraProviders] = useState<Record<ExtraProviderId, ExtraProviderConfig>>(
    () => getProviderSettings().providers,
  );
  const [extraModelLists, setExtraModelLists] = useState<Record<ExtraProviderId, string[]>>({
    openai: [...PROVIDER_META.openai.curatedModels],
    openrouter: [...PROVIDER_META.openrouter.curatedModels],
    deepseek: [...PROVIDER_META.deepseek.curatedModels],
    groq: [...PROVIDER_META.groq.curatedModels],
    anthropic: [...PROVIDER_META.anthropic.curatedModels],
    custom: [],
  });
  const [extraBusy, setExtraBusy] = useState<string | null>(null);
  const [showExtraKey, setShowExtraKey] = useState<Record<string, boolean>>({});

  const [cfAccountId, setCfAccountId] = useState('');
  const [cfToken, setCfToken] = useState('');
  const [showGemini, setShowGemini] = useState(false);
  const [showGlm, setShowGlm] = useState(false);
  const [showCfToken, setShowCfToken] = useState(false);

  const [logo, setLogo] = useState<string | null>(null);
  const [watermark, setWatermark] = useState<Omit<WatermarkSettings, 'logo'>>(defaultWatermarkSettings);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [listeningVoices, setListeningVoices] = useState<ListeningVoiceSettings>(getListeningVoiceSettings());
  const [voiceSampleMode, setVoiceSampleMode] = useState<'single' | 'double'>('single');
  const [voiceSampleText, setVoiceSampleText] = useState('안녕하세요. 오늘은 한국어 듣기 연습을 하겠습니다.');
  const [voiceSample, setVoiceSample] = useState<{ src: string; label: string } | null>(null);
  const [voiceSampleBusy, setVoiceSampleBusy] = useState(false);
  const voiceSampleRef = useRef<HTMLAudioElement>(null);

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
    const provider = getProviderSettings();
    const savedWatermark = getWatermarkSettings();
    setActiveProvider(provider.activeProvider);
    setQaProvider(provider.qaProvider);
    setGeminiKey(provider.geminiApiKey);
    setGeminiModel(provider.geminiModel);
    setGeminiModels((current) => Array.from(new Set([provider.geminiModel, ...PROVIDER_META.gemini.curatedModels, ...current])).filter(Boolean));
    setGlmKey(provider.glmApiKey);
    setNvidiaModel(provider.nvidiaModel);
    setNvidiaModels((current) => Array.from(new Set([provider.nvidiaModel, ...current])).filter(Boolean));
    setExtraProviders(provider.providers);
    setExtraModelLists((current) => {
      const next = { ...current };
      for (const id of EXTRA_PROVIDER_IDS) {
        next[id] = Array.from(new Set([provider.providers[id]?.model || '', ...PROVIDER_META[id].curatedModels, ...(current[id] || [])])).filter(Boolean);
      }
      return next;
    });
    setCfAccountId(provider.cloudflareAccountId);
    setCfToken(provider.cloudflareApiToken);
    setLogo(savedWatermark.logo);
    setWatermark({ opacity: savedWatermark.opacity, scale: savedWatermark.scale, radius: savedWatermark.radius });
    setListeningVoices(getListeningVoiceSettings());
  }, []);

  useEffect(() => {
    loadLocalSettings();
    refreshStatus();

    const openSettings = (event: Event) => {
      const requested = (event as CustomEvent<string>).detail;
      if (requested === 'api' || requested === 'audio' || requested === 'watermark' || requested === 'telegram' || requested === 'account') setSection(requested);
      else setSection('account');
      loadLocalSettings();
      refreshStatus();
      setOpen(true);
    };

    window.addEventListener('topik:open-settings', openSettings as EventListener);
    return () => window.removeEventListener('topik:open-settings', openSettings as EventListener);
  }, [loadLocalSettings, refreshStatus]);

  const accountLabel = useMemo(() => {
    if (status?.authorized) return 'Signed in · Content admin';
    if (status?.authenticated) return 'Signed in · Database access';
    return 'Content database · Not signed in';
  }, [status]);
  const groupedNvidiaModels = useMemo(() => groupNvidiaModels(Array.from(new Set([nvidiaModel, ...nvidiaModels])).filter(Boolean)), [nvidiaModel, nvidiaModels]);

  const saveApiSettings = () => {
    saveProviderSettings({
      geminiApiKey: geminiKey,
      geminiModel,
      glmApiKey: glmKey,
      nvidiaModel,
      cloudflareAccountId: cfAccountId,
      cloudflareApiToken: cfToken,
      activeProvider,
      qaProvider,
      providers: extraProviders,
    });
    setMessage('API settings saved.');
  };

  const checkLatestGeminiModels = async () => {
    if (geminiModelsBusy) return;
    if (!geminiKey.trim()) {
      setMessage('Enter your Gemini API key before checking latest Gemini models.');
      return;
    }
    setGeminiModelsBusy(true);
    setMessage(null);
    try {
      const result = await fetchLatestProviderModels('gemini', geminiKey);
      const merged = Array.from(new Set([...result.models, ...PROVIDER_META.gemini.curatedModels, geminiModel])).filter(Boolean);
      setGeminiModels(merged);
      if (result.latestModel) setGeminiModel(result.latestModel);
      setMessage(`Found ${result.models.length} live Gemini models. Latest selected: ${result.latestModel || geminiModel}. Save to apply.`);
    } catch (error: any) {
      setMessage(error?.message || 'Unable to check latest Gemini models.');
    } finally {
      setGeminiModelsBusy(false);
    }
  };

  const testGeminiModel = async () => {
    if (geminiTestBusy) return;
    if (!geminiKey.trim()) {
      setMessage('Enter your Gemini API key before testing a model.');
      return;
    }
    setGeminiTestBusy(true);
    setMessage(null);
    try {
      const reply = await testProviderConnection('gemini', geminiKey, geminiModel);
      setMessage(`Gemini model test passed: ${geminiModel}${reply ? ` · ${reply.slice(0, 80)}` : ''}`);
    } catch (error: any) {
      setMessage(`Gemini model test failed: ${error?.message || 'No response.'}`);
    } finally {
      setGeminiTestBusy(false);
    }
  };

  const loadNvidiaModels = async () => {
    if (nvidiaModelsBusy) return;
    setNvidiaModelsBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/nvidia-models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: glmKey.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || `NVIDIA model list failed (${response.status})`);
      const models = Array.isArray(data?.models) ? data.models.filter((item: unknown): item is string => typeof item === 'string') : [];
      if (!models.length) throw new Error('NVIDIA returned no available models.');
      setNvidiaModels(Array.from(new Set([
        ...RECOMMENDED_NVIDIA_MODELS.map((model) => model.id),
        nvidiaModel,
        ...models,
      ])).filter(Boolean));
      setMessage(`Loaded ${models.length} live-listed NVIDIA models. Curated models remain available; test one before saving.`);
    } catch (error: any) {
      setMessage(error?.message || 'Unable to load NVIDIA models.');
    } finally {
      setNvidiaModelsBusy(false);
    }
  };

  const testNvidiaModel = async () => {
    if (nvidiaTestBusy) return;
    if (!glmKey.trim()) {
      setMessage('Enter your NVIDIA API key before testing a model.');
      return;
    }
    setNvidiaTestBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/glm-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: glmKey.trim(), model: nvidiaModel, prompt: 'Reply with exactly: MT EPS TOPIK OK' }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || `Model test failed (${response.status})`);
      const reply = String(data?.choices?.[0]?.message?.content || '').trim();
      setMessage(`Model test passed: ${nvidiaModel}${reply ? ` · ${reply.slice(0, 100)}` : ''}`);
    } catch (error: any) {
      setMessage(`Model test failed: ${error?.message || 'No response.'}`);
    } finally {
      setNvidiaTestBusy(false);
    }
  };

  const checkLatestExtraModels = async (id: ExtraProviderId) => {
    if (extraBusy) return;
    const entry = extraProviders[id];
    setExtraBusy(`models:${id}`);
    setMessage(null);
    try {
      const result = await fetchLatestProviderModels(id, entry.apiKey, entry.baseUrl);
      const merged = Array.from(new Set([...result.models, ...PROVIDER_META[id].curatedModels, entry.model])).filter(Boolean);
      setExtraModelLists((prev) => ({ ...prev, [id]: merged }));
      if (result.latestModel) {
        setExtraProviders((prev) => ({ ...prev, [id]: { ...prev[id], model: result.latestModel } }));
      }
      setMessage(`Checked ${PROVIDER_META[id].label}: ${result.models.length} live models found.${result.latestModel ? ` Latest selected: ${result.latestModel}` : ''}`);
    } catch (error: any) {
      setMessage(error?.message || `Unable to check latest ${PROVIDER_META[id].label} models.`);
    } finally {
      setExtraBusy(null);
    }
  };

  const testExtraProviderModel = async (id: ExtraProviderId) => {
    if (extraBusy) return;
    const entry = extraProviders[id];
    if (!entry.apiKey.trim()) {
      setMessage(`Enter your ${PROVIDER_META[id].label} API key before testing.`);
      return;
    }
    setExtraBusy(`test:${id}`);
    setMessage(null);
    try {
      const reply = await testProviderConnection(id, entry.apiKey, entry.model, entry.baseUrl);
      setMessage(`${PROVIDER_META[id].label} test passed (${entry.model})${reply ? ` · ${reply.slice(0, 80)}` : ''}`);
    } catch (error: any) {
      setMessage(`${PROVIDER_META[id].label} test failed: ${error?.message || 'No response.'}`);
    } finally {
      setExtraBusy(null);
    }
  };

  const hasKeyForTab = (tab: ApiProviderTab): boolean => {
    if (tab === 'gemini') return geminiKey.trim().length >= 10;
    if (tab === 'nvidia') return glmKey.trim().length >= 10;
    if (tab === 'cloudflare') return Boolean(cfAccountId.trim() && cfToken.trim());
    return (extraProviders[tab]?.apiKey || '').trim().length >= 10;
  };

  const saveWatermark = () => {
    saveWatermarkSettings({ logo, ...watermark });
    setMessage('Watermark settings saved.');
  };

  const saveAudio = () => {
    saveListeningVoiceSettings(listeningVoices);
    setMessage('Listening voice settings saved.');
  };

  const clearVoiceSample = () => {
    voiceSampleRef.current?.pause();
    if (voiceSampleRef.current) voiceSampleRef.current.currentTime = 0;
    setVoiceSample(null);
  };

  const handleGenerateVoiceSample = async () => {
    if (voiceSampleBusy) return;
    setVoiceSampleBusy(true);
    setMessage(null);
    clearVoiceSample();
    try {
      saveListeningVoiceSettings(listeningVoices);
      const result = await generateListeningVoiceSample(voiceSampleText, voiceSampleMode, getProviderSettings().geminiApiKey);
      setVoiceSample({ src: `data:${result.audioMimeType};base64,${result.audioBase64}`, label: result.voiceLabel });
      setMessage('Voice sample generated. It is temporary and was not saved to the database.');
    } catch (error: any) {
      setMessage(`Voice sample error: ${error?.message || 'Generation failed.'}`);
    } finally {
      setVoiceSampleBusy(false);
    }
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
      setMessage('Content database connected.');
    } catch (error: any) {
      setMessage(error?.message || 'Sign in failed.');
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

      {(open || embedded) && (
        <div className={embedded ? 'studio-workspace-page' : 'studio-modal-layer fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-sm sm:p-6'} role={embedded ? 'region' : 'dialog'} aria-modal={embedded ? undefined : true} aria-label="Settings" onMouseDown={(event) => { if (!embedded && event.target === event.currentTarget) setOpen(false); }}>
          <div className={embedded ? 'studio-workspace-panel w-full max-w-4xl overflow-hidden rounded-[26px] border border-white/80 bg-white' : 'studio-modal-panel max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl overflow-y-auto rounded-[26px] border border-white/80 bg-white shadow-[0_30px_100px_rgba(15,23,42,0.28)] sm:max-h-[calc(100dvh-3rem)]'}>
            <div className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xl font-black text-slate-900">Settings</div>
                  <div className="text-xs font-semibold text-slate-500">Database, AI providers, voices and watermark</div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('topik:open-updates'))} className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600" aria-label="App updates" title="App updates">
                    <ArrowPathIcon className="h-5 w-5" />
                  </button>
                  {!embedded && <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-600">
                    <XMarkIcon className="h-5 w-5" />
                  </button>}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1 sm:gap-2">
                {([
                  ['account', 'Database', UserCircleIcon],
                  ['telegram', 'Telegram', PaperAirplaneIcon],
                  ['api', 'API Keys', KeyIcon],
                  ['audio', 'Voices', SpeakerWaveIcon],
                  ['watermark', 'Watermark', PhotoIcon],
                ] as const).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { setSection(id); setMessage(null); }}
                    className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[10px] font-extrabold sm:flex-row sm:px-2 sm:text-xs ${section === id ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}
                  >
                    <Icon className="h-4 w-4" /> {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-5">
              {section === 'account' && (
                <div>
                  <div className={`mb-4 rounded-2xl border p-4 ${status?.authenticated ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}>
                    <div className="flex items-center gap-2">
                      {status?.authenticated && <CheckCircleIcon className="h-5 w-5 text-emerald-600" />}
                      <div className="font-black text-slate-900">{accountLabel}</div>
                    </div>
                    {status?.email && <div className="mt-1 break-all text-xs font-semibold text-slate-600">{status.email}</div>}
                    {status?.authenticated && (
                      <>
                        <div className="mt-2 text-xs font-semibold leading-relaxed text-slate-600">
                          This sign-in manages the connected Content Bank. Editing requires database admin permission.
                        </div>
                        <button type="button" onClick={handleSignOut} className="mt-3 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-extrabold text-emerald-700">Sign Out</button>
                      </>
                    )}
                  </div>

                  {!status?.authenticated && (
                    <div className="space-y-3">
                      <div>
                        <label htmlFor="content-bank-email" className="mb-1 block text-xs font-extrabold text-slate-600">Email</label>
                        <input id="content-bank-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="your@email.com" className={inputClass} />
                      </div>
                      <div>
                        <label htmlFor="content-bank-password" className="mb-1 block text-xs font-extrabold text-slate-600">Password</label>
                        <input id="content-bank-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="Minimum 8 characters" className={inputClass} />
                      </div>
                      <div>
                        <button type="button" onClick={handleSignIn} disabled={authBusy} className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50">Sign In</button>
                      </div>
                      <div className="rounded-xl bg-indigo-50 p-3 text-xs font-semibold leading-relaxed text-indigo-800">
                        Use the email and password for your connected content database. Telegram connects separately in Auto with its bot token and channel link or ID.
                      </div>
                    </div>
                  )}
                </div>
              )}

              {section === 'telegram' && <div className="space-y-3"><h3 className="font-bold">Telegram Studio</h3><p className="text-sm leading-7 text-slate-600">Connect your bot, select chapters and themes, then review questions before publishing.</p><button type="button" className="studio-primary" onClick={() => window.dispatchEvent(new CustomEvent('topik:open-auto'))}>Open Telegram Studio</button></div>}

              {section === 'api' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3 space-y-3">
                    <div className="text-xs font-black text-indigo-950">Active AI Provider Routing</div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="block">
                        <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Primary Generator</span>
                        <StudioSelect
                          ariaLabel="Active AI Provider"
                          value={activeProvider}
                          onChange={(val) => {
                            const next = val as ActiveProviderMode;
                            setActiveProvider(next);
                            if (next !== 'auto') setApiTab(next);
                            setMessage(null);
                          }}
                          options={[
                            { value: 'auto', label: 'Auto (NVIDIA + Gemini)' },
                            { value: 'gemini', label: 'Gemini only (Selected model)' },
                            { value: 'nvidia', label: 'NVIDIA only (Selected model)' },
                            { value: 'openai', label: 'OpenAI only' },
                            { value: 'openrouter', label: 'OpenRouter only' },
                            { value: 'deepseek', label: 'DeepSeek only' },
                            { value: 'groq', label: 'Groq only' },
                            { value: 'anthropic', label: 'Anthropic Claude only' },
                            { value: 'custom', label: 'Custom OpenAI API only' },
                          ]}
                        />
                      </div>
                      <div className="block">
                        <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">QA Reviewer</span>
                        <StudioSelect
                          ariaLabel="QA Reviewer Provider"
                          value={qaProvider}
                          onChange={(val) => { setQaProvider(val as QaProviderMode); setMessage(null); }}
                          options={[
                            { value: 'same', label: 'Same as generator' },
                            { value: 'auto', label: 'Auto (Dual QA when available)' },
                            { value: 'gemini', label: 'Gemini' },
                            { value: 'nvidia', label: 'NVIDIA' },
                            { value: 'openai', label: 'OpenAI' },
                            { value: 'openrouter', label: 'OpenRouter' },
                            { value: 'deepseek', label: 'DeepSeek' },
                            { value: 'groq', label: 'Groq' },
                            { value: 'anthropic', label: 'Anthropic Claude' },
                            { value: 'custom', label: 'Custom OpenAI API' },
                          ]}
                        />
                      </div>
                    </div>
                    <div className="text-[11px] font-semibold text-indigo-900/80">
                      Pick a dedicated provider (e.g. Gemini only or NVIDIA only) and check live latest models below before saving.
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 rounded-2xl bg-slate-100 p-1.5" role="tablist" aria-label="AI Providers">
                    {API_PROVIDER_TABS.map((tab) => {
                      const active = apiTab === tab.id;
                      const configured = hasKeyForTab(tab.id);
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => { setApiTab(tab.id); setMessage(null); }}
                          className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-extrabold transition ${active ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                          <span className={`h-2 w-2 rounded-full ${configured ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div hidden={apiTab !== 'gemini'} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                    <SecretField label="Gemini API Key" value={geminiKey} onChange={setGeminiKey} visible={showGemini} onToggle={() => setShowGemini((v) => !v)} placeholder="Gemini API key (AIza...)" />
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label htmlFor="gemini-model" className="block text-xs font-extrabold text-slate-600">Gemini model (Latest first)</label>
                        <button type="button" onClick={checkLatestGeminiModels} disabled={geminiModelsBusy} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-extrabold text-slate-700 disabled:opacity-50">
                          {geminiModelsBusy ? 'Checking…' : 'Check latest models'}
                        </button>
                      </div>
                      <StudioSelect
                        id="gemini-model"
                        ariaLabel="Gemini model"
                        value={geminiModel}
                        onChange={(val) => { setGeminiModel(val); setMessage(null); }}
                        options={geminiModels.map((model) => ({ value: model, label: model }))}
                      />
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button type="button" onClick={testGeminiModel} disabled={geminiTestBusy} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-extrabold text-slate-700 disabled:opacity-50">{geminiTestBusy ? 'Testing…' : 'Test Gemini Model'}</button>
                        <button type="button" onClick={saveApiSettings} className="rounded-xl bg-indigo-600 px-3 py-2.5 text-xs font-extrabold text-white">Save Gemini</button>
                      </div>
                    </div>
                  </div>

                  <div hidden={apiTab !== 'nvidia'} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
                    <SecretField label="NVIDIA API Key" value={glmKey} onChange={setGlmKey} visible={showGlm} onToggle={() => setShowGlm((v) => !v)} placeholder="nvapi-..." />
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">Fixed NVIDIA endpoint</div>
                      <div className="mt-1 break-all text-xs font-bold text-slate-700">{NVIDIA_API_BASE_URL}</div>
                      <div className="mt-1 text-[11px] font-semibold text-slate-500">You only enter the API key. The app manages this URL.</div>
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label htmlFor="nvidia-model" className="block text-xs font-extrabold text-slate-600">NVIDIA model</label>
                        <button type="button" onClick={loadNvidiaModels} disabled={nvidiaModelsBusy} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-extrabold text-slate-600 disabled:opacity-50">
                          {nvidiaModelsBusy ? 'Loading…' : 'Refresh models'}
                        </button>
                      </div>
                      <StudioSelect
                        id="nvidia-model"
                        ariaLabel="NVIDIA model"
                        value={nvidiaModel}
                        onChange={(val) => { setNvidiaModel(val); setMessage(null); }}
                        options={[
                          ...groupedNvidiaModels.recommended.map((model): StudioSelectOption => ({
                            value: model.id,
                            label: `${model.label} · ${model.id}`,
                            group: 'Recommended Models',
                          })),
                          ...groupedNvidiaModels.chat.map((model): StudioSelectOption => ({
                            value: model,
                            label: model,
                            group: 'All Compatible Chat Models',
                          })),
                          ...groupedNvidiaModels.vision.map((model): StudioSelectOption => ({
                            value: model,
                            label: model,
                            group: 'Vision Models',
                          })),
                        ]}
                      />
                      <div className="mt-2 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-indigo-800">
                        GLM 5.2 stays in Recommended Models even when NVIDIA Refresh omits it. Select it, use Test Model to confirm access for your key, then Save Model.
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button type="button" onClick={testNvidiaModel} disabled={nvidiaTestBusy} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-extrabold text-slate-700 disabled:opacity-50">{nvidiaTestBusy ? 'Testing…' : 'Test Model'}</button>
                        <button type="button" onClick={saveApiSettings} className="rounded-xl bg-indigo-600 px-3 py-2.5 text-xs font-extrabold text-white">Save Model</button>
                      </div>
                      <div className="mt-2 text-[11px] font-semibold text-slate-500">Used by Create, Library, Listen and Knowledge. Only chat-compatible models are selectable.</div>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">Advanced NVIDIA services</div>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">{ADVANCED_NVIDIA_SERVICES.map((service) => <div key={service.id} className="rounded-xl bg-white p-2.5"><div className="text-xs font-black text-slate-800">{service.label}</div><div className="mt-0.5 break-all text-[10px] font-semibold text-slate-500">{service.id}</div><div className="mt-1 text-[10px] font-semibold text-slate-400">{service.use}</div></div>)}</div>
                      <div className="mt-2 text-[10px] font-semibold text-slate-500">These require specialized endpoints and are intentionally not mixed into the chat-model dropdown.</div>
                    </div>
                  </div>

                  {EXTRA_PROVIDER_IDS.map((id) => {
                    const meta = PROVIDER_META[id];
                    const cfg = extraProviders[id] || { apiKey: '', model: meta.defaultModel, baseUrl: '' };
                    const models = extraModelLists[id] || [];
                    return (
                      <div key={id} hidden={apiTab !== id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-black text-slate-900">{meta.label}</div>
                          {meta.baseUrl && <span className="truncate text-[10px] font-semibold text-slate-400">{meta.baseUrl}</span>}
                        </div>
                        {id === 'custom' && (
                          <label className="block">
                            <span className="mb-1 block text-xs font-extrabold text-slate-600">Base URL (https://.../v1)</span>
                            <input
                              value={cfg.baseUrl || ''}
                              onChange={(event) => setExtraProviders((prev) => ({ ...prev, [id]: { ...cfg, baseUrl: event.target.value } }))}
                              placeholder="https://api.example.com/v1"
                              className={inputClass}
                            />
                          </label>
                        )}
                        <SecretField
                          label={`${meta.label} API Key`}
                          value={cfg.apiKey}
                          onChange={(value) => setExtraProviders((prev) => ({ ...prev, [id]: { ...cfg, apiKey: value } }))}
                          visible={Boolean(showExtraKey[id])}
                          onToggle={() => setShowExtraKey((prev) => ({ ...prev, [id]: !prev[id] }))}
                          placeholder={meta.keyPlaceholder}
                        />
                        <div>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <label htmlFor={`provider-model-${id}`} className="block text-xs font-extrabold text-slate-600">Model</label>
                            <button
                              type="button"
                              onClick={() => void checkLatestExtraModels(id)}
                              disabled={Boolean(extraBusy)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-extrabold text-slate-700 disabled:opacity-50"
                            >
                              {extraBusy === `models:${id}` ? 'Checking…' : 'Check latest models'}
                            </button>
                          </div>
                          {models.length > 0 && (
                            <StudioSelect
                              id={`provider-model-${id}`}
                              ariaLabel={`${meta.label} model`}
                              value={models.includes(cfg.model) ? cfg.model : '__custom__'}
                              onChange={(val) => {
                                if (val !== '__custom__') {
                                  setExtraProviders((prev) => ({ ...prev, [id]: { ...cfg, model: val } }));
                                }
                              }}
                              options={[
                                ...models.map((model) => ({ value: model, label: model })),
                                { value: '__custom__', label: 'Custom model ID…' },
                              ]}
                            />
                          )}
                          <input
                            aria-label={`${meta.label} model ID`}
                            value={cfg.model}
                            onChange={(event) => setExtraProviders((prev) => ({ ...prev, [id]: { ...cfg, model: event.target.value } }))}
                            placeholder={meta.defaultModel || 'Enter model ID (e.g. gpt-6.2-sol)'}
                            className={`${inputClass} ${models.length > 0 ? 'mt-2' : ''}`}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button type="button" onClick={() => void testExtraProviderModel(id)} disabled={Boolean(extraBusy)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-extrabold text-slate-700 disabled:opacity-50">
                            {extraBusy === `test:${id}` ? 'Testing…' : 'Test Model'}
                          </button>
                          <button type="button" onClick={saveApiSettings} className="rounded-xl bg-indigo-600 px-3 py-2.5 text-xs font-extrabold text-white">Save Provider</button>
                        </div>
                      </div>
                    );
                  })}

                  <div hidden={apiTab !== 'cloudflare'} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                    <div>
                      <label className="mb-1 block text-xs font-extrabold text-slate-600">Cloudflare Account ID</label>
                      <input value={cfAccountId} onChange={(e) => setCfAccountId(e.target.value)} placeholder="Account ID" className={inputClass} />
                    </div>
                    <SecretField label="Cloudflare API Token" value={cfToken} onChange={setCfToken} visible={showCfToken} onToggle={() => setShowCfToken((v) => !v)} placeholder="API token" />
                  </div>

                  <button type="button" onClick={saveApiSettings} className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-extrabold text-white">Save API Settings</button>
                  <div className="rounded-xl bg-amber-50 p-3 text-xs font-semibold leading-relaxed text-amber-800">
                    These provider keys stay in this app's local storage on this device (and encrypted in your Telegram automation Vault when running Auto). Supabase secret keys are not stored here.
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

              {section === 'audio' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-violet-100 bg-violet-50 p-4 text-xs font-semibold leading-relaxed text-violet-900">
                    Single-speaker questions use one voice. Two-speaker dialogues map every <b>Man:</b> and <b>Woman:</b> turn to separate voices.
                  </div>
                  {([
                    ['singleVoice', 'Single speaker voice'],
                    ['manVoice', 'Man voice'],
                    ['womanVoice', 'Woman voice'],
                  ] as const).map(([key, label]) => (
                    <div key={key} className="block">
                      <span className="mb-1 block text-xs font-extrabold text-slate-600">{label}</span>
                      <StudioSelect
                        ariaLabel={label}
                        value={listeningVoices[key]}
                        onChange={(val) => { clearVoiceSample(); setListeningVoices((current) => ({ ...current, [key]: val })); }}
                        options={ttsVoices.map(([name, style]) => ({ value: name, label: `${name} — ${style}` }))}
                      />
                    </div>
                  ))}
                  <label className="block">
                    <span className="mb-1 block text-xs font-extrabold text-slate-600">Voice direction</span>
                    <textarea rows={3} maxLength={300} value={listeningVoices.direction} onChange={(event) => { clearVoiceSample(); setListeningVoices((current) => ({ ...current, direction: event.target.value })); }} className={inputClass} placeholder="Example: Calm, clear Korean exam voice at a slightly slow pace." />
                  </label>
                  <button type="button" onClick={saveAudio} className="w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-extrabold text-white">Save Listening Voices</button>
                  <div className="border-t-2 border-slate-900 pt-4">
                    <div className="text-sm font-black text-slate-950">Voice test</div>
                    <div className="mt-1 text-xs font-semibold text-slate-500">Generate and listen before using the voice in a question.</div>
                    <div className="mt-3 grid grid-cols-2 border-2 border-slate-900">
                      {(['single', 'double'] as const).map((mode) => (
                        <button key={mode} type="button" onClick={() => { clearVoiceSample(); setVoiceSampleMode(mode); }} className={`px-3 py-3 text-xs font-extrabold ${voiceSampleMode === mode ? 'bg-slate-950 text-white' : 'bg-transparent text-slate-700'}`}>{mode === 'single' ? 'Single speaker' : 'Two speakers'}</button>
                      ))}
                    </div>
                    <label className="mt-3 block">
                      <span className="mb-1 block text-xs font-extrabold text-slate-600">Korean sample text</span>
                      <textarea rows={4} value={voiceSampleText} onChange={(event) => { clearVoiceSample(); setVoiceSampleText(event.target.value); }} className={inputClass} placeholder={voiceSampleMode === 'double' ? 'Man: 안녕하세요.\nWoman: 네, 안녕하세요.' : '안녕하세요.'} />
                    </label>
                    <button type="button" onClick={handleGenerateVoiceSample} disabled={voiceSampleBusy} className="mt-3 flex w-full items-center justify-center gap-2 bg-slate-950 px-4 py-3 text-sm font-extrabold text-white disabled:bg-slate-400">
                      <SpeakerWaveIcon className="h-5 w-5" /> {voiceSampleBusy ? 'Generating sample…' : 'Generate voice sample'}
                    </button>
                    {voiceSample && (
                      <div className="mt-3 border-l-4 border-[#e5523b] bg-[#fff7e9] p-3">
                        <audio ref={voiceSampleRef} src={voiceSample.src} preload="metadata" />
                        <div className="text-xs font-black text-slate-900">Sample ready · {voiceSample.label}</div>
                        <div className="mt-3 grid grid-cols-3 gap-2">
                          <button type="button" onClick={() => voiceSampleRef.current?.play()} className="flex items-center justify-center gap-1 bg-slate-950 px-2 py-2 text-xs font-extrabold text-white"><PlayIcon className="h-4 w-4" /> Play</button>
                          <button type="button" onClick={() => voiceSampleRef.current?.pause()} className="flex items-center justify-center gap-1 border-2 border-slate-900 px-2 py-2 text-xs font-extrabold text-slate-900"><StopIcon className="h-4 w-4" /> Stop</button>
                          <button type="button" onClick={clearVoiceSample} className="flex items-center justify-center gap-1 border-2 border-rose-600 px-2 py-2 text-xs font-extrabold text-rose-700"><TrashIcon className="h-4 w-4" /> Clear</button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl bg-amber-50 p-3 text-xs font-semibold leading-relaxed text-amber-800">Voice choices are free to configure. Audio generation still uses the Gemini API quota; it is not an unlimited cloud TTS service.</div>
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
