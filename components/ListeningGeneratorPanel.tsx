import React, { useMemo, useState } from 'react';
import { SpeakerWaveIcon, XMarkIcon, PaperClipIcon } from '@heroicons/react/24/solid';
import { generateListeningContent } from '../services/listeningService';
import type { ListeningData } from '../types';
import type { LogEntry } from '../services/geminiService';

export const ListeningGeneratorPanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ListeningData | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);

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
      const geminiKey = (localStorage.getItem('user_gemini_api_key') || '').trim();
      const glmKey = (localStorage.getItem('user_glm_api_key') || '').trim();
      if (!geminiKey) throw new Error('Save your Gemini API key in Settings first.');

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

      const result = await generateListeningContent(source, imageData, geminiKey, glmKey, (entry) => {
        setLogs((previous) => {
          const index = previous.findIndex((item) => item.step === entry.step);
          if (index < 0) return [...previous, entry];
          const next = [...previous];
          next[index] = entry;
          return next;
        });
      });
      setData(result);
      window.dispatchEvent(new CustomEvent('topik:generated-content', { detail: result }));
    } catch (err: any) {
      setError(err?.message || 'Listening generation failed.');
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-full bg-violet-700 px-4 py-3 text-sm font-extrabold text-white shadow-xl active:scale-95"
      >
        <SpeakerWaveIcon className="h-5 w-5" /> Listening
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="mx-auto my-4 max-w-3xl rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <div className="text-xl font-black text-slate-900">EPS-TOPIK Listening + Audio</div>
            <div className="text-xs font-semibold text-slate-500">GLM/Gemini question generation → Gemini QA → Gemini TTS</div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-600">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <textarea
          value={source}
          onChange={(event) => setSource(event.target.value)}
          rows={6}
          placeholder="Paste chapter/textbook concept, dialogue idea, vocabulary, or instruction here..."
          className="mt-4 w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm font-semibold text-slate-700 outline-none focus:border-violet-500"
        />

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700">
            <PaperClipIcon className="h-5 w-5" />
            {file ? file.name : 'Attach source image'}
            <input type="file" accept="image/*" className="hidden" onChange={(event) => setFile(event.target.files?.[0] || null)} />
          </label>
          {file && <button type="button" onClick={() => setFile(null)} className="text-xs font-bold text-rose-600">Remove image</button>}
          <button
            type="button"
            onClick={generate}
            disabled={loading || (!source.trim() && !file)}
            className="ml-auto rounded-xl bg-violet-700 px-5 py-3 text-sm font-extrabold text-white shadow disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {loading ? 'Generating…' : 'Generate Listening'}
          </button>
        </div>

        {logs.length > 0 && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {logs.map((log) => (
              <div key={log.step} className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">
                {log.status === 'done' ? '✓' : log.status === 'error' ? '!' : '…'} {log.step} · {log.model}
              </div>
            ))}
          </div>
        )}

        {error && <div className="mt-4 rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-700">{error}</div>}

        {data && (
          <div className="mt-5 rounded-2xl border border-violet-200 bg-violet-50/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-lg font-black text-slate-900">{data.title}</div>
              <div className="rounded-full bg-violet-100 px-3 py-1 text-xs font-extrabold text-violet-700">{data.listening_type} · {data.speaker_mode}</div>
            </div>

            {audioSrc ? (
              <audio controls preload="metadata" src={audioSrc} className="mt-4 w-full" />
            ) : (
              <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-700">Question generated, but TTS audio failed. Retry after checking Gemini model/quota.</div>
            )}

            <div className="mt-5 text-base font-black text-slate-900">{data.question_text}</div>
            <div className="mt-3 grid gap-2">
              {data.options.map((option, index) => (
                <div key={option.id} className="rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-700 shadow-sm">
                  {['①', '②', '③', '④'][index]} {option.text}
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">정답: {data.correct_answer}</div>
            <div className="mt-2 rounded-xl bg-white p-3 text-sm font-semibold leading-relaxed text-slate-700">{data.explanation_mm}</div>

            <button type="button" onClick={() => setShowTranscript((value) => !value)} className="mt-3 text-xs font-extrabold text-violet-700 underline">
              {showTranscript ? 'Hide transcript' : 'Show private transcript'}
            </button>
            {showTranscript && <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-900 p-3 text-xs text-slate-100">{data.transcript_kr}</pre>}

            <div className="mt-4 text-xs font-bold text-slate-500">This item is already sent to EPS Content Bank Draft panel. Choose Chapter and press Save Draft there.</div>
          </div>
        )}
      </div>
    </div>
  );
};
