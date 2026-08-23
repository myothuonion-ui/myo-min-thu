import React, { useEffect, useMemo, useState } from 'react';
import { SpeakerWaveIcon, XMarkIcon, PaperClipIcon } from '@heroicons/react/24/solid';
import { generateListeningContent } from '../services/listeningService';
import type { ListeningData } from '../types';
import type { LogEntry } from '../services/geminiService';
import { getProviderSettings } from '../services/appSettingsService';

export const ListeningGeneratorPanel: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ListeningData | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [speakerChoice, setSpeakerChoice] = useState<'auto' | 'single' | 'double'>('auto');

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    window.addEventListener('topik:open-listening', handleOpen);
    return () => window.removeEventListener('topik:open-listening', handleOpen);
  }, []);

  const audioSrc = useMemo(() => data?.audio_base64
    ? `data:${data.audio_mime_type || 'audio/wav'};base64,${data.audio_base64}`
    : null, [data]);

  const generate = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    setData(null);
    setLogs([]);

    try {
      const settings = getProviderSettings();
      if (!settings.geminiApiKey) throw new Error('Save your Gemini API key in Settings first.');

      let imageData: { mimeType: string; base64: string } | null = null;
      if (file) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        imageData = { mimeType: file.type || 'image/png', base64: dataUrl.split(',')[1] || '' };
      }

      const speakerInstruction = speakerChoice === 'single'
        ? 'Required format: single speaker. Set speaker_mode to single and do not use speaker labels.'
        : speakerChoice === 'double'
          ? 'Required format: two-speaker dialogue. Set speaker_mode to double and label every turn Man: or Woman:.'
          : 'Choose single or two speakers automatically based on the question.';
      const result = await generateListeningContent(`${speakerInstruction}\n${source}`.trim(), imageData, settings.geminiApiKey, settings.glmApiKey, (entry) => {
        setLogs((previous) => {
          const index = previous.findIndex((item) => item.step === entry.step);
          if (index < 0) return [...previous, entry];
          const next = [...previous];
          next[index] = entry;
          return next;
        });
      });
      setData(result);
      window.dispatchEvent(new CustomEvent('topik:load-generator-content', { detail: result }));
    } catch (err: any) {
      setError(err?.message || 'Listening generation failed.');
    } finally {
      setLoading(false);
    }
  };

  if (!open && !embedded) return null;

  return (
    <div className={embedded ? 'studio-workspace-page' : 'studio-modal-layer fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-slate-950/45 p-2 backdrop-blur-md sm:p-5'} role={embedded ? 'region' : 'dialog'} aria-modal={embedded ? undefined : true} aria-label="Listening Generator" onMouseDown={(event) => { if (!embedded && event.target === event.currentTarget && !loading) setOpen(false); }}>
      <div className={embedded ? 'studio-workspace-panel w-full max-w-5xl overflow-hidden rounded-[28px] border border-white/80 bg-white/95 p-4 sm:p-6' : 'studio-modal-panel max-h-[calc(100dvh-1rem)] w-full max-w-3xl overflow-y-auto rounded-[28px] border border-white/80 bg-white/95 p-4 shadow-[0_30px_100px_rgba(15,23,42,0.22)] backdrop-blur-2xl sm:max-h-[calc(100dvh-2.5rem)] sm:p-5'}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xl font-black text-slate-950"><SpeakerWaveIcon className="h-6 w-6 text-violet-600" /> MT EPS TOPIK Listening</div>
            <div className="mt-1 text-xs font-semibold text-slate-500">GLM/Gemini generation → independent QA → Gemini TTS</div>
          </div>
          {!embedded && <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-600 transition hover:bg-slate-200">
            <XMarkIcon className="h-5 w-5" />
          </button>}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-1.5">
          {(['auto', 'single', 'double'] as const).map((choice) => (
            <button key={choice} type="button" onClick={() => setSpeakerChoice(choice)} className={`rounded-xl px-2 py-2.5 text-xs font-extrabold capitalize ${speakerChoice === choice ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-500'}`}>{choice === 'double' ? 'Two speakers' : choice}</button>
          ))}
        </div>

        <textarea
          value={source}
          onChange={(event) => setSource(event.target.value)}
          rows={6}
          placeholder="Optional: add a chapter, topic, vocabulary, dialogue idea, or instruction. Leave blank for Full Auto."
          className="mt-4 w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm font-semibold text-slate-700 outline-none focus:border-violet-500"
        />

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 shadow-sm transition hover:-translate-y-0.5">
            <PaperClipIcon className="h-5 w-5" />
            {file ? file.name : 'Attach source image'}
            <input type="file" accept="image/*" className="hidden" onChange={(event) => setFile(event.target.files?.[0] || null)} />
          </label>
          {file && <button type="button" onClick={() => setFile(null)} className="text-xs font-bold text-rose-600">Remove image</button>}
          <button
            type="button"
            onClick={generate}
            disabled={loading}
            className="ml-auto rounded-2xl bg-gradient-to-r from-violet-700 via-indigo-600 to-cyan-600 px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-violet-600/10 transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:bg-slate-300"
          >
            {loading ? 'Generating…' : source.trim() || file ? 'Generate Listening' : 'Full Auto Listening'}
          </button>
        </div>

        {logs.length > 0 && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {logs.map((log, index) => (
              <div key={log.step} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs font-bold text-slate-600">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[10px] font-black text-violet-600 shadow-sm">{log.status === 'done' ? '✓' : index + 1}</span>
                <span className="truncate">{log.step}</span>
                <span className="ml-auto rounded-full bg-white px-2 py-1 text-[9px] font-black text-slate-400">{log.model}</span>
              </div>
            ))}
          </div>
        )}

        {error && <div className="mt-4 rounded-2xl bg-rose-50 p-3 text-sm font-bold text-rose-700">{error}</div>}

        {data && (
          <div className="mt-5 rounded-[24px] border border-violet-100 bg-gradient-to-br from-violet-50/80 to-cyan-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-lg font-black text-slate-900">{data.title}</div>
              <div className="rounded-full bg-white px-3 py-1 text-xs font-extrabold text-violet-700 shadow-sm">{data.listening_type} · {data.speaker_mode}</div>
            </div>

            {audioSrc ? (
              <audio controls preload="metadata" src={audioSrc} className="mt-4 w-full" />
            ) : (
              <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-700">Question generated, but TTS audio failed. Retry after checking Gemini model/quota.</div>
            )}

            <div className="mt-5 text-base font-black text-slate-900">{data.question_text}</div>
            <div className="mt-3 grid gap-2">
              {data.options.map((option, index) => (
                <div key={option.id} className="rounded-2xl bg-white px-4 py-3 text-sm font-bold text-slate-700 shadow-sm">
                  {['①', '②', '③', '④'][index]} {option.text}
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-2xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">정답: {data.correct_answer}</div>
            <div className="mt-2 rounded-2xl bg-white p-3 text-sm font-semibold leading-relaxed text-slate-700">{data.explanation_mm}</div>

            <button type="button" onClick={() => setShowTranscript((value) => !value)} className="mt-3 text-xs font-extrabold text-violet-700 underline">
              {showTranscript ? 'Hide transcript' : 'Show private transcript'}
            </button>
            {showTranscript && <pre className="mt-2 whitespace-pre-wrap rounded-2xl bg-slate-950 p-3 text-xs text-slate-100">{data.transcript_kr}</pre>}

            <button type="button" onClick={() => { setOpen(false); window.setTimeout(() => window.dispatchEvent(new CustomEvent('topik:open-content-bank')), 0); }} className="mt-4 w-full rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-extrabold text-emerald-700">Open Content Bank & Save Draft</button>
          </div>
        )}
      </div>
    </div>
  );
};
