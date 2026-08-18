import React, { useEffect, useState } from 'react';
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

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    window.addEventListener('topik:open-db-source', handleOpen);
    return () => window.removeEventListener('topik:open-db-source', handleOpen);
  }, []);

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
      setMessage(`Generated from Chapter ${chapter} knowledge. Preview the card below, then open Content Bank to save it.`);
    } catch (error: any) {
      setMessage(error?.message || 'Database Source generation failed.');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-md">
      <div className={`mx-auto my-8 overflow-hidden rounded-[28px] border border-white/80 bg-white/90 p-5 shadow-[0_30px_100px_rgba(15,23,42,0.22)] backdrop-blur-2xl ${generated ? 'max-w-5xl' : 'max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xl font-black text-slate-950"><CircleStackIcon className="h-6 w-6 text-cyan-700" /> Database Source</div>
            <div className="mt-1 text-xs font-semibold text-slate-500">Chapter 1–60 verified knowledge → AI generation → card preview</div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-600 transition hover:bg-slate-200">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-extrabold text-slate-600">Chapter</label>
            <select value={chapter} onChange={(event) => setChapter(Number(event.target.value))} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold outline-none focus:border-cyan-500">
              {chapters.map((number) => <option key={number} value={number}>Chapter {number}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-extrabold text-slate-600">Skill</label>
            <select value={skill} onChange={(event) => setSkill(event.target.value as DatabaseGenerationSkill)} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold outline-none focus:border-cyan-500">
              {skills.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-cyan-100 bg-gradient-to-r from-cyan-50 to-indigo-50 p-3 text-xs font-semibold leading-relaxed text-cyan-950">
          Only <b>source-extracted / verified, active</b> Chapter Knowledge is used. If a chapter has no trusted knowledge, generation is blocked instead of inventing textbook facts.
        </div>

        {(knowledgeCount !== null || chapterTitle) && (
          <div className="mt-3 flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50/80 p-3 text-xs font-bold text-slate-600">
            <div>{chapterTitle}</div>
            {knowledgeCount !== null && <div className="rounded-full bg-white px-3 py-1 text-[10px] font-black text-cyan-700 shadow-sm">{knowledgeCount} trusted atoms</div>}
          </div>
        )}

        <button
          type="button"
          onClick={generate}
          disabled={loading}
          className="mt-4 w-full rounded-2xl bg-gradient-to-r from-cyan-700 via-cyan-600 to-indigo-600 px-5 py-4 text-sm font-extrabold text-white shadow-lg shadow-cyan-700/10 transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:bg-slate-300"
        >
          {loading ? 'Loading knowledge & generating…' : `Generate ${skills.find((item) => item.id === skill)?.label || skill}`}
        </button>

        {logs.length > 0 && (
          <div className="mt-4 grid gap-2">
            {logs.map((log, index) => (
              <div key={log.step} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs font-bold text-slate-600">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[10px] font-black text-indigo-600 shadow-sm">{log.status === 'done' ? '✓' : index + 1}</span>
                <span>{log.step}</span>
                <span className="ml-auto rounded-full bg-white px-2 py-1 text-[9px] font-black text-slate-400">{log.model}</span>
              </div>
            ))}
          </div>
        )}

        {message && (
          <div className={`mt-4 rounded-2xl p-3 text-sm font-bold ${message.startsWith('Generated') ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
            {message}
          </div>
        )}

        {generated && (
          <div className="mt-5 rounded-[24px] border border-slate-200 bg-slate-100/80 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-black text-slate-900">Generated card preview</div>
                <div className="text-xs font-semibold text-slate-500">Actual output card. Card template styling is unchanged.</div>
              </div>
              <button type="button" onClick={() => setGenerated(null)} className="rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-slate-600 shadow-sm">Hide preview</button>
            </div>
            <div className="mx-auto h-[650px] max-w-[590px] overflow-hidden rounded-2xl bg-white shadow-inner">
              <div style={{ transform: 'scale(0.34)', transformOrigin: 'top left', width: 1640 }}>
                <FlashcardCanvas data={generated} />
              </div>
            </div>
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('topik:open-content-bank'))} className="mt-4 w-full rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-extrabold text-emerald-700">Open Content Bank & Save Draft</button>
          </div>
        )}
      </div>
    </div>
  );
};
