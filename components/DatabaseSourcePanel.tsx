import React, { useState } from 'react';
import { CircleStackIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { generateFlashcardContent, type LogEntry } from '../services/geminiService';
import { generateListeningContent } from '../services/listeningService';
import { getChapterGenerationContext, type DatabaseGenerationSkill } from '../services/chapterKnowledgeService';
import { FlashcardCanvas } from './FlashcardCanvas';
import type { FlashcardContent } from '../types';

const chapters = Array.from({ length: 60 }, (_, index) => index + 1);
const skills: { id: DatabaseGenerationSkill; label: string }[] = [
  { id: 'vocab', label: 'Vocabulary' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'blank', label: 'Blank Q' },
  { id: 'reading', label: 'Reading Q' },
  { id: 'listening', label: 'Listening Q + Audio' },
];

export const DatabaseSourcePanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [chapter, setChapter] = useState(1);
  const [skill, setSkill] = useState<DatabaseGenerationSkill>('reading');
  const [loading, setLoading] = useState(false);
  const [knowledgeCount, setKnowledgeCount] = useState<number | null>(null);
  const [chapterTitle, setChapterTitle] = useState('');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [generated, setGenerated] = useState<FlashcardContent | null>(null);

  const addLog = (entry: LogEntry) => {
    setLogs((previous) => {
      const index = previous.findIndex((item) => item.step === entry.step);
      if (index < 0) return [...previous, entry];
      const next = [...previous];
      next[index] = entry;
      return next;
    });
  };

  const generate = async () => {
    if (loading) return;
    setLoading(true);
    setMessage(null);
    setLogs([]);
    setKnowledgeCount(null);
    setGenerated(null);

    try {
      const geminiKey = (localStorage.getItem('user_gemini_api_key') || '').trim();
      const glmKey = (localStorage.getItem('user_glm_api_key') || '').trim();
      const cfAccountId = (localStorage.getItem('user_cf_account_id') || '').trim();
      const cfApiToken = (localStorage.getItem('user_cf_api_token') || '').trim();
      if (!geminiKey) throw new Error('Save your Gemini API key in Settings first.');

      const context = await getChapterGenerationContext(chapter, skill);
      setKnowledgeCount(context.knowledgeCount);
      setChapterTitle(context.chapter.title_ko || `Chapter ${chapter}`);
      if (!context.ready) {
        throw new Error(context.warning || `Chapter ${chapter} has no verified knowledge yet.`);
      }

      let result: FlashcardContent;
      if (skill === 'listening') {
        result = await generateListeningContent(context.generationContext, null, geminiKey, glmKey, addLog);
      } else {
        result = await generateFlashcardContent(
          context.generationContext,
          skill,
          null,
          [],
          geminiKey,
          glmKey,
          cfAccountId,
          cfApiToken,
          addLog,
        );
      }

      (result as any).source_mode = 'database';
      (result as any).source_chapter = chapter;
      (result as any).source_knowledge_count = context.knowledgeCount;
      (result as any).source_chapter_title = context.chapter.title_ko;

      setGenerated(result);
      window.dispatchEvent(new CustomEvent('topik:suggest-chapter', { detail: chapter }));
      window.dispatchEvent(new CustomEvent('topik:generated-content', { detail: result }));
      setMessage(`Generated from Chapter ${chapter} knowledge. Preview the card below, then use DB Draft to save it.`);
    } catch (error: any) {
      setMessage(error?.message || 'Database Source generation failed.');
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-4 top-20 z-40 flex items-center gap-2 rounded-full bg-cyan-700 px-4 py-3 text-sm font-extrabold text-white shadow-xl active:scale-95"
      >
        <CircleStackIcon className="h-5 w-5" /> DB Source
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className={`mx-auto my-8 rounded-3xl bg-white p-5 shadow-2xl ${generated ? 'max-w-5xl' : 'max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <div className="text-xl font-black text-slate-900">Database Source Generator</div>
            <div className="text-xs font-semibold text-slate-500">Chapter 1–60 verified knowledge → AI generation → card preview</div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-600">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-extrabold text-slate-600">Chapter</label>
            <select value={chapter} onChange={(event) => setChapter(Number(event.target.value))} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold">
              {chapters.map((number) => <option key={number} value={number}>Chapter {number}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-extrabold text-slate-600">Skill</label>
            <select value={skill} onChange={(event) => setSkill(event.target.value as DatabaseGenerationSkill)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold">
              {skills.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-cyan-50 p-3 text-xs font-semibold leading-relaxed text-cyan-900">
          Only <b>source-extracted / verified, active</b> Chapter Knowledge is used. If a chapter has no trusted knowledge, generation is blocked instead of inventing textbook facts.
        </div>

        {(knowledgeCount !== null || chapterTitle) && (
          <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs font-bold text-slate-600">
            {chapterTitle && <div>{chapterTitle}</div>}
            {knowledgeCount !== null && <div className="mt-1">Trusted knowledge atoms: {knowledgeCount}</div>}
          </div>
        )}

        <button
          type="button"
          onClick={generate}
          disabled={loading}
          className="mt-4 w-full rounded-xl bg-cyan-700 px-5 py-4 text-sm font-extrabold text-white shadow disabled:bg-slate-300"
        >
          {loading ? 'Loading knowledge & generating…' : `Generate ${skills.find((item) => item.id === skill)?.label || skill}`}
        </button>

        {logs.length > 0 && (
          <div className="mt-4 grid gap-2">
            {logs.map((log) => (
              <div key={log.step} className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">
                {log.status === 'done' ? '✓' : log.status === 'error' ? '!' : '…'} {log.step} · {log.model}
              </div>
            ))}
          </div>
        )}

        {message && (
          <div className={`mt-4 rounded-xl p-3 text-sm font-bold ${message.startsWith('Generated') ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
            {message}
          </div>
        )}

        {generated && (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-100 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-black text-slate-900">Generated card preview</div>
                <div className="text-xs font-semibold text-slate-500">This is the actual card produced from the selected database chapter.</div>
              </div>
              <button type="button" onClick={() => setGenerated(null)} className="rounded-lg bg-white px-3 py-2 text-xs font-extrabold text-slate-600 shadow-sm">Hide preview</button>
            </div>
            <div className="mx-auto h-[650px] max-w-[590px] overflow-hidden rounded-xl bg-white shadow-inner">
              <div style={{ transform: 'scale(0.34)', transformOrigin: 'top left', width: 1640 }}>
                <FlashcardCanvas data={generated} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
