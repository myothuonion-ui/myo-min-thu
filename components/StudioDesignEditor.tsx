import React, { useState } from 'react';
import { STUDIO_TYPES, STUDIO_THEMES, TYPE_NAMES, THEME_NAMES, normalizeStudioSettings, type StudioSettings } from '../supabase/functions/_shared/studio-layout';
import { StudioSelect } from './StudioSelect';

export const StudioDesignEditor: React.FC<{ value: StudioSettings; onChange: (value: StudioSettings) => void }> = ({ value, onChange }) => {
  const [error, setError] = useState('');
  const settings = normalizeStudioSettings(value);
  const brand = settings.branding;
  const changeBrand = (change: Partial<typeof brand>) => onChange({ ...settings, branding: { ...brand, ...change } });
  const upload = async (file?: File) => {
    if (!file) return;
    setError('');
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 250_000) { setError('Choose a PNG, JPEG or WebP under 250 KB.'); return; }
    const reader = new FileReader();
    reader.onload = () => changeBrand({ logo: String(reader.result) });
    reader.onerror = () => setError('Could not read this logo. Choose another file.');
    reader.readAsDataURL(file);
  };
  const useAppLogo = async () => {
    try {
      // Only the app-owned asset is fetched; arbitrary URL logos are not used.
      const blob = await (await fetch(`${import.meta.env.BASE_URL}brand/mt-logo.png`)).blob();
      const img = new Image();
      const objectUrl = URL.createObjectURL(blob);
      img.onload = () => {
        const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
        canvas.getContext('2d')!.drawImage(img,0,0,256,256);
        changeBrand({ logo: canvas.toDataURL('image/png') }); URL.revokeObjectURL(objectUrl);
      };
      img.onerror = () => { URL.revokeObjectURL(objectUrl); setError('App logo could not be loaded.'); };
      img.src = objectUrl;
    } catch { setError('App logo could not be loaded.'); }
  };
  return <div className="studio-design-editor space-y-4">
    <div><h3 className="font-bold text-slate-900">Themes by question type</h3><p className="mt-1 text-xs text-slate-500">Each type keeps its own theme. Create mode uses its existing designs.</p></div>
    <div className="space-y-2">{STUDIO_TYPES.map((type) => <div key={type} className="grid grid-cols-[95px_1fr] items-center gap-2 sm:grid-cols-[100px_1fr_1fr]">
      <span className="text-xs font-bold text-slate-700">{TYPE_NAMES[type]}</span>
      <StudioSelect
        ariaLabel={`${TYPE_NAMES[type]} theme`}
        value={settings.themes[type]}
        onChange={(val) => onChange({ ...settings, themes: { ...settings.themes, [type]: val as any } })}
        options={STUDIO_THEMES.map((theme) => ({ value: theme, label: THEME_NAMES[theme] }))}
      />
      <StudioSelect
        ariaLabel={`${TYPE_NAMES[type]} output`}
        value={settings.outputs[type]}
        onChange={(val) => onChange({ ...settings, outputs: { ...settings.outputs, [type]: val as any } })}
        className="col-start-2 sm:col-start-auto"
        options={[
          { value: 'text', label: 'Text' },
          { value: 'template', label: 'Built-in Image' },
        ]}
      />
    </div>)}</div>
    <details className="rounded-xl border border-slate-200 p-3" open>
      <summary className="cursor-pointer text-sm font-bold text-slate-800">Your branding</summary>
      <div className="mt-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {brand.logo && <img src={brand.logo} alt="Your logo" className="h-12 w-12 rounded-xl object-contain" />}
          <label className="studio-secondary cursor-pointer">Upload logo<input aria-label="Upload card logo" type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} /></label>
          <button type="button" className="studio-secondary" onClick={() => void useAppLogo()}>Use MT logo</button>
          {brand.logo && <button type="button" className="studio-secondary" onClick={() => changeBrand({ logo: '' })}>Remove logo</button>}
        </div>
        <label className="studio-field">Logo text<input aria-label="Logo text" className="studio-input" value={brand.logoText} maxLength={80} onChange={(e) => changeBrand({ logoText: e.target.value })} /></label>
        <label className="studio-field">Footer text<input aria-label="Footer text" className="studio-input" value={brand.footer} maxLength={100} onChange={(e) => changeBrand({ footer: e.target.value })} /></label>
        <div className="grid grid-cols-2 gap-3">
          <div className="studio-field">
            <span>Logo position</span>
            <StudioSelect
              ariaLabel="Logo position"
              value={brand.position}
              onChange={(val) => changeBrand({ position: val as typeof brand.position })}
              options={[
                { value: 'header', label: 'Header' },
                { value: 'footer', label: 'Footer' },
                { value: 'watermark', label: 'Watermark' },
                { value: 'hidden', label: 'Hidden' },
              ]}
            />
          </div>
          <label className="studio-field">Logo opacity · {Math.round(brand.opacity * 100)}%<input aria-label="Logo opacity" type="range" min="0" max="1" step="0.05" value={brand.opacity} onChange={(e) => changeBrand({ opacity: Number(e.target.value) })} /></label>
        </div>
        {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      </div>
    </details>
  </div>;
};
