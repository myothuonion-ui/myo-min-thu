import React, { useMemo, useState } from 'react';
import { ArrowPathIcon, PencilSquareIcon, SparklesIcon, TrashIcon, PlusIcon } from '@heroicons/react/24/solid';
import type { FlashcardContent } from '../types';
import { ResponsiveCardPreview } from './ResponsiveCardPreview';
import { CardFitGuard, type CardFitState } from './CardFitGuard';
import { regenerateListeningAudio } from '../services/listeningService';
import { getProviderSettings } from '../services/appSettingsService';
import { validateFlashcardContent } from '../services/generationValidationService';
import { StudioSelect } from './StudioSelect';

const hiddenKeys = new Set([
  'type', 'id', 'logo', 'logo_settings', 'image', 'image_settings', 'audio_base64',
  'audio_mime_type', 'tts_model', 'tts_voice', 'image_error',
]);

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const labelFor = (key: string) => key.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

function setAtPath(source: any, path: Array<string | number>, value: any) {
  const next = clone(source);
  let target = next;
  path.slice(0, -1).forEach((part) => { target = target[part]; });
  target[path[path.length - 1]] = value;
  return next;
}

function emptyLike(value: any) {
  if (typeof value === 'string') return '';
  if (typeof value === 'number') return 0;
  if (Array.isArray(value)) return [];
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, emptyLike(child)]));
  }
  return '';
}

interface FieldEditorProps {
  fieldKey: string;
  value: any;
  path: Array<string | number>;
  draft: FlashcardContent;
  onChange: (draft: FlashcardContent) => void;
}

const FieldEditor: React.FC<FieldEditorProps> = ({ fieldKey, value, path, draft, onChange }) => {
  if (hiddenKeys.has(fieldKey) || fieldKey.startsWith('source_') || value === undefined || value === null) return null;
  const update = (nextValue: any) => onChange(setAtPath(draft, path, nextValue));
  const inputClass = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold leading-relaxed text-slate-800 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100';

  if (typeof value === 'string') {
    const multiline = value.length > 70 || /passage|explanation|context|usage|transcript|quote|question_text|meaning/.test(fieldKey);
    const options = fieldKey === 'speaker_mode' ? ['single', 'double'] : fieldKey === 'listening_type' ? ['single_statement', 'question_response', 'dialogue'] : null;
    const answerOptions = fieldKey === 'correct_answer' && Array.isArray((draft as any).options)
      ? (draft as any).options.map((option: any) => String(option?.text ?? option ?? '')).filter(Boolean)
      : null;
    return (
      <div className="block">
        <span className="mb-1.5 block text-[10px] font-black uppercase tracking-[0.13em] text-slate-500">{labelFor(fieldKey)}</span>
        {answerOptions && answerOptions.length > 0 ? (
          <StudioSelect
            ariaLabel={labelFor(fieldKey)}
            value={value}
            onChange={(val) => update(val)}
            options={[
              ...(!answerOptions.includes(value) ? [{ value, label: 'Invalid current answer — choose one' }] : []),
              ...answerOptions.map((option: string, index: number) => ({ value: option, label: `${index + 1}. ${option}` })),
            ]}
          />
        ) : options ? (
          <StudioSelect
            ariaLabel={labelFor(fieldKey)}
            value={value}
            onChange={(val) => update(val)}
            options={options.map((option) => ({ value: option, label: labelFor(option) }))}
          />
        ) : multiline ? (
          <textarea value={value} onChange={(event) => update(event.target.value)} rows={Math.min(8, Math.max(3, Math.ceil(value.length / 90)))} className={inputClass} />
        ) : (
          <input value={value} onChange={(event) => update(event.target.value)} className={inputClass} />
        )}
      </div>
    );
  }

  if (typeof value === 'number') {
    return (
      <label className="block">
        <span className="mb-1.5 block text-[10px] font-black uppercase tracking-[0.13em] text-slate-500">{labelFor(fieldKey)}</span>
        <input type="number" value={value} onChange={(event) => update(Number(event.target.value))} className={inputClass} />
      </label>
    );
  }

  if (Array.isArray(value)) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="text-[10px] font-black uppercase tracking-[0.13em] text-slate-500">{labelFor(fieldKey)}</div>
          <button type="button" onClick={() => update([...value, emptyLike(value[0] ?? '')])} className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[10px] font-extrabold text-indigo-700 shadow-sm"><PlusIcon className="h-3.5 w-3.5" /> Add</button>
        </div>
        <div className="space-y-3">
          {value.map((item, index) => (
            <div key={index} className="relative rounded-xl border border-white bg-white p-3 pr-10 shadow-sm">
              <div className="mb-2 text-[10px] font-black text-slate-400">{index + 1}</div>
              {typeof item === 'object' && item !== null ? (
                <div className="space-y-3">
                  {Object.entries(item).map(([childKey, childValue]) => <FieldEditor key={childKey} fieldKey={childKey} value={childValue} path={[...path, index, childKey]} draft={draft} onChange={onChange} />)}
                </div>
              ) : (
                <input value={String(item ?? '')} onChange={(event) => onChange(setAtPath(draft, [...path, index], event.target.value))} className={inputClass} />
              )}
              <button type="button" onClick={() => update(value.filter((_, itemIndex) => itemIndex !== index))} className="absolute right-2 top-2 rounded-lg p-1.5 text-slate-300 transition hover:bg-rose-50 hover:text-rose-600" aria-label={`Remove ${labelFor(fieldKey)} ${index + 1}`}><TrashIcon className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (typeof value === 'object') {
    return (
      <div className="rounded-2xl border border-slate-200 p-3">
        <div className="mb-3 text-[10px] font-black uppercase tracking-[0.13em] text-slate-500">{labelFor(fieldKey)}</div>
        <div className="space-y-3">{Object.entries(value).map(([childKey, childValue]) => <FieldEditor key={childKey} fieldKey={childKey} value={childValue} path={[...path, childKey]} draft={draft} onChange={onChange} />)}</div>
      </div>
    );
  }

  return null;
};

interface UnifiedCardEditorProps {
  draft: FlashcardContent;
  original: FlashcardContent;
  onChange: (draft: FlashcardContent) => void;
  onCancel: () => void;
  onFinalize: () => void;
}

export const UnifiedCardEditor: React.FC<UnifiedCardEditorProps> = ({ draft, original, onChange, onCancel, onFinalize }) => {
  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');
  const [fit, setFit] = useState<CardFitState>('checking');
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioMessage, setAudioMessage] = useState<string | null>(null);
  const quality = useMemo(() => validateFlashcardContent(draft), [draft]);
  const sourceLabel = useMemo(() => {
    const source = draft as any;
    if (source.source_mode !== 'database') return 'Generated working copy';
    return `Verified chapter source · Chapter ${source.source_chapter || '—'}`;
  }, [draft]);

  const updateDraft = (next: FlashcardContent) => {
    if (draft.type === 'listening' && next.type === 'listening' && (
      next.transcript_kr !== draft.transcript_kr || next.speaker_mode !== draft.speaker_mode
    )) {
      const { audio_base64: _audio, audio_mime_type: _mime, tts_model: _model, tts_voice: _voice, ...withoutStaleAudio } = next;
      setAudioMessage('Transcript or speaker changed. Regenerate audio so it matches the edited text.');
      onChange(withoutStaleAudio as FlashcardContent);
      return;
    }
    onChange(next);
  };

  const regenerateAudio = async () => {
    if (draft.type !== 'listening' || audioBusy) return;
    setAudioBusy(true);
    setAudioMessage(null);
    try {
      onChange(await regenerateListeningAudio(draft, getProviderSettings().geminiApiKey));
      setAudioMessage('Audio regenerated with the current shared voice settings.');
    } catch (error: any) {
      setAudioMessage(error?.message || 'Audio regeneration failed.');
    } finally {
      setAudioBusy(false);
    }
  };

  return (
    <section className="mt-5 overflow-hidden rounded-[26px] border border-indigo-100 bg-white shadow-[0_24px_70px_rgba(79,70,229,0.10)]">
      <header className="border-b border-slate-100 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-lg font-black text-slate-950"><PencilSquareIcon className="h-5 w-5 text-indigo-600" /> Review & Edit</div>
            <div className="mt-1 text-xs font-semibold text-slate-500">{sourceLabel}. The official source remains unchanged.</div>
          </div>
          <div className="flex rounded-xl bg-slate-100 p-1 lg:hidden">
            {(['edit', 'preview'] as const).map((tab) => <button key={tab} type="button" onClick={() => setMobileTab(tab)} className={`rounded-lg px-3 py-2 text-xs font-extrabold capitalize ${mobileTab === tab ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}>{tab}</button>)}
          </div>
        </div>
      </header>

      <div className="grid min-w-0 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <div className={`${mobileTab === 'preview' ? 'hidden lg:block' : 'block'} max-h-[72dvh] overflow-y-auto border-r border-slate-100 p-4 sm:p-6`}>
          <div className="space-y-4">
            {Object.entries(draft as any).map(([key, value]) => <FieldEditor key={key} fieldKey={key} value={value} path={[key]} draft={draft} onChange={updateDraft} />)}
            {draft.type === 'listening' && (
              <div className="rounded-2xl border border-violet-100 bg-violet-50 p-3">
                <button type="button" onClick={regenerateAudio} disabled={audioBusy || quality.errors.length > 0} className="w-full rounded-xl bg-violet-600 px-4 py-3 text-xs font-extrabold text-white disabled:bg-slate-300">{audioBusy ? 'Generating audio…' : draft.audio_base64 ? 'Regenerate Audio with Saved Voices' : 'Generate Audio with Saved Voices'}</button>
                {audioMessage && <div className="mt-2 text-xs font-bold leading-relaxed text-violet-900">{audioMessage}</div>}
              </div>
            )}
          </div>
        </div>

        <div className={`${mobileTab === 'edit' ? 'hidden lg:block' : 'block'} min-w-0 bg-slate-50/70 p-3 sm:p-5`}>
          <div className={`mb-3 border-l-4 p-3 text-xs font-bold ${quality.errors.length > 0 ? 'border-rose-600 bg-rose-50 text-rose-800' : quality.warnings.length > 0 ? 'border-amber-500 bg-amber-50 text-amber-800' : 'border-emerald-600 bg-emerald-50 text-emerald-800'}`}>
            <div className="font-black">{quality.errors.length > 0 ? 'Question quality check failed' : quality.warnings.length > 0 ? 'Question is valid; review length warnings' : 'Question quality check passed'}</div>
            {[...quality.errors, ...quality.warnings].slice(0, 4).map((issue) => <div key={issue} className="mt-1">• {issue}</div>)}
          </div>
          <CardFitGuard content={draft} onChange={setFit} />
          <div className="mt-3"><ResponsiveCardPreview content={draft} /></div>
        </div>
      </div>

      <footer className="grid gap-2 border-t border-slate-100 bg-white p-4 sm:grid-cols-[auto_auto_1fr] sm:px-6">
        <button type="button" onClick={() => onChange(clone(original))} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-extrabold text-slate-700"><ArrowPathIcon className="h-4 w-4" /> Reset source</button>
        <button type="button" onClick={onCancel} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-extrabold text-slate-500">Cancel</button>
        <button type="button" onClick={onFinalize} disabled={fit === 'checking' || fit === 'overflow' || quality.errors.length > 0} className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/15 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"><SparklesIcon className="h-5 w-5" /> {quality.errors.length > 0 ? 'Fix question quality to continue' : fit === 'overflow' ? 'Shorten text to continue' : fit === 'checking' ? 'Checking card fit…' : 'Render Final Card'}</button>
      </footer>
    </section>
  );
};
