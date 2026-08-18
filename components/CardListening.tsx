import React, { useState } from 'react';
import { ListeningData } from '../types';

interface Props {
  data: ListeningData;
}

export const CardListening: React.FC<Props> = ({ data }) => {
  const [showTranscript, setShowTranscript] = useState(false);
  const audioSrc = data.audio_base64
    ? `data:${data.audio_mime_type || 'audio/wav'};base64,${data.audio_base64}`
    : null;

  return (
    <div className="w-full h-full flex flex-col bg-white text-slate-900 p-16">
      <div className="flex items-center justify-between border-b-4 border-emerald-600 pb-6">
        <div>
          <div className="text-2xl font-black tracking-widest text-emerald-700">EPS-TOPIK 듣기</div>
          <div className="mt-2 text-5xl font-black">{data.title || '다음을 듣고 물음에 답하십시오.'}</div>
        </div>
        <div className="rounded-full bg-emerald-100 px-6 py-3 text-xl font-extrabold text-emerald-800">
          {data.speaker_mode === 'double' ? '2 Speakers' : '1 Speaker'}
        </div>
      </div>

      <div className="mt-10 rounded-3xl border-2 border-emerald-200 bg-emerald-50 p-8">
        <div className="mb-4 text-xl font-extrabold text-emerald-900">Audio Preview</div>
        {audioSrc ? (
          <audio controls preload="metadata" src={audioSrc} className="w-full" />
        ) : (
          <div className="rounded-2xl bg-white p-5 text-xl font-bold text-amber-700">Audio was not generated. You can retry TTS after checking the Gemini API key.</div>
        )}
      </div>

      <div className="mt-10 text-4xl font-black leading-snug">{data.question_text}</div>

      <div className="mt-8 grid grid-cols-1 gap-5">
        {(data.options || []).map((option) => (
          <div key={option.id} className="flex items-start gap-5 rounded-2xl border-2 border-slate-200 bg-slate-50 px-7 py-5 text-3xl font-bold leading-snug">
            <span className="shrink-0 text-emerald-700">{['①', '②', '③', '④'][option.id - 1] || `${option.id}.`}</span>
            <span>{option.text}</span>
          </div>
        ))}
      </div>

      <div className="mt-auto pt-10">
        <div className="rounded-3xl bg-slate-900 p-8 text-white">
          <div className="text-xl font-bold text-emerald-300">정답 / Answer</div>
          <div className="mt-2 text-3xl font-black">{data.correct_answer}</div>
          {data.explanation_mm && <div className="mt-5 text-2xl leading-relaxed text-slate-100">{data.explanation_mm}</div>}
        </div>

        <button
          type="button"
          onClick={() => setShowTranscript((value) => !value)}
          className="mt-5 rounded-xl border border-slate-300 bg-white px-5 py-3 text-lg font-extrabold text-slate-600"
        >
          {showTranscript ? 'Hide private transcript' : 'Show private transcript'}
        </button>
        {showTranscript && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-xl leading-relaxed text-slate-700">
            {data.transcript_kr}
          </div>
        )}
      </div>
    </div>
  );
};
