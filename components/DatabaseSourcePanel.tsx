import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowPathIcon,
  CircleStackIcon,
  DocumentArrowDownIcon,
  MagnifyingGlassIcon,
  SparklesIcon,
  XMarkIcon,
} from '@heroicons/react/24/solid';
import { generateFlashcardContent, type LogEntry } from '../services/geminiService';
import { generateListeningContent } from '../services/listeningService';
import {
  getChapterGenerationContext,
  getDatabaseQuestions,
  type ChapterContextResult,
  type DatabaseGenerationSkill,
  type DatabaseQuestionItem,
} from '../services/chapterKnowledgeService';
import { getProviderSettings } from '../services/appSettingsService';
import type { FlashcardContent } from '../types';
import { ResponsiveCardPreview } from './ResponsiveCardPreview';

const chapters = Array.from({ length: 60 }, (_, index) => index + 1);
const skills: { id: DatabaseGenerationSkill; label: string }[] = [
  { id: 'vocab', label: 'Vocabulary' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'blank', label: 'Blank Q' },
  { id: 'reading', label: 'Reading Q' },
  { id: 'listening', label: 'Listening' },
];

type SourceView = 'official' | 'generator';

export const DatabaseSourcePanel: React.FC<{ embedded?: boolean; hideHeader?: boolean }> = ({ embedded = false, hideHeader = false }) => {
  const [open, setOpen] = useState(false);
  const [sourceView, setSourceView] = useState<SourceView>('official');
  const [chapter, setChapter] = useState(1);
  const [skill, setSkill] = useState<DatabaseGenerationSkill>('reading');
  const [context, setContext] = useState<ChapterContextResult | null>(null);
  const [questions, setQuestions] = useState<DatabaseQuestionItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [generated, setGenerated] = useState<FlashcardContent | null>(null);
  const generationRun = useRef(0);

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    window.addEventListener('topik:open-db-source', handleOpen);
    return () => window.removeEventListener('topik:open-db-source', handleOpen);
  }, []);

  useEffect(() => {
    if (embedded || !open) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !generating) setOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [embedded, open, generating]);

  const loadSource = useCallback(async () => {
    if (!open && !embedded) return;
    setLoading(true);
    setMessage(null);
    try {
      if (sourceView === 'official') {
        const [questionResult, contextResult] = await Promise.all([
          getDatabaseQuestions(chapter, skill),
          getChapterGenerationContext(chapter, skill),
        ]);
        setQuestions(questionResult.questions);
        setContext(contextResult);
      } else {
        const result = await getChapterGenerationContext(chapter, skill);
        setContext(result);
        setQuestions([]);
      }
    } catch (error: any) {
      setQuestions([]);
      setContext(null);
      setMessage(error?.message || 'Unable to load the selected source.');
    } finally {
      setLoading(false);
    }
  }, [chapter, embedded, open, skill, sourceView]);

  useEffect(() => {
    loadSource();
  }, [loadSource]);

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
    if (generating) return;
    const run = ++generationRun.current;
    setGenerating(true);
    setMessage(null);
    setLogs([]);
    setGenerated(null);

    try {
      const settings = getProviderSettings();
      if (!settings.geminiApiKey) throw new Error('Save your Gemini API key in Settings first.');
      const freshContext = await getChapterGenerationContext(chapter, skill);
      setContext(freshContext);
      if (!freshContext.ready) {
        throw new Error(freshContext.warning || `Chapter ${chapter} has no verified knowledge yet.`);
      }

      let result: FlashcardContent;
      const reportProgress = (entry: LogEntry) => { if (run === generationRun.current) addLog(entry); };
      if (skill === 'listening') {
        result = await generateListeningContent(
          freshContext.generationContext,
          null,
          settings.geminiApiKey,
          settings.glmApiKey,
          reportProgress,
        );
      } else {
        result = await generateFlashcardContent(
          freshContext.generationContext,
          skill,
          null,
          [],
          settings.geminiApiKey,
          settings.glmApiKey,
          settings.cloudflareAccountId,
          settings.cloudflareApiToken,
          reportProgress,
        );
      }

      Object.assign(result as any, {
        source_mode: 'database',
        source_chapter: chapter,
        source_knowledge_count: freshContext.knowledgeCount,
        source_textbook_page_count: freshContext.textbookPageCount,
        source_chapter_title: freshContext.chapter.title_ko,
      });
      if (run !== generationRun.current) return;
      loadContent(result);
      setMessage(`Generated from Chapter ${chapter} Official Data. Review the preview or save it in Content Bank.`);
    } catch (error: any) {
      if (run !== generationRun.current) return;
      setMessage(error?.message || 'Generator Input failed.');
    } finally {
      if (run === generationRun.current) setGenerating(false);
    }
  };

  const cancelGeneration = () => {
    generationRun.current += 1;
    setGenerating(false);
    setLogs([]);
    setMessage('Generation cancelled. Chapter and skill selections were kept.');
  };

  const loadContent = (content: FlashcardContent) => {
    setGenerated(content);
    window.dispatchEvent(new CustomEvent('topik:suggest-chapter', { detail: chapter }));
    window.dispatchEvent(new CustomEvent('topik:load-generator-content', { detail: content }));
  };

  const selectQuestion = (item: DatabaseQuestionItem) => {
    loadContent(item.content);
    setMessage(`Loaded ${item.contentId || item.id} into the Generator and Content Bank.`);
  };

  const openSettings = (section: 'account' | 'api') => {
    setOpen(false);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent('topik:open-settings', { detail: section })), 0);
  };

  const openContentBank = () => {
    setOpen(false);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent('topik:open-content-bank')), 0);
  };

  const filteredQuestions = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return questions;
    return questions.filter((item) =>
      [item.contentId, item.title, item.questionText, item.status, item.verificationStatus]
        .some((value) => String(value || '').toLowerCase().includes(query)),
    );
  }, [questions, search]);

  if (!open && !embedded) return null;

  return (
    <div
      className={embedded ? 'studio-workspace-page' : 'studio-modal-layer fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/50 p-2 backdrop-blur-md sm:p-5'}
      role={embedded ? 'region' : 'dialog'}
      aria-modal={embedded ? undefined : true}
      aria-label="DB Source"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !generating) setOpen(false); }}
    >
      <section className={embedded ? 'studio-workspace-panel flex w-full max-w-6xl flex-col overflow-visible rounded-[26px] border border-white/80 bg-white/95' : 'studio-modal-panel flex max-h-[calc(100dvh-1rem)] w-full max-w-6xl flex-col overflow-hidden rounded-[26px] border border-white/80 bg-white/95 shadow-[0_30px_110px_rgba(15,23,42,0.30)] sm:max-h-[calc(100dvh-2.5rem)]'}>
        {!hideHeader && <header className="z-20 flex shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 py-4 backdrop-blur-xl sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xl font-black text-slate-950">
              <CircleStackIcon className="h-6 w-6 shrink-0 text-cyan-700" />
              <span>DB Source</span>
            </div>
            <div className="mt-1 truncate text-xs font-semibold text-slate-500">Browse official database questions or generate from verified chapter knowledge</div>
          </div>
          {!embedded && <button type="button" onClick={() => !generating && setOpen(false)} disabled={generating} className="shrink-0 rounded-full bg-slate-100 p-2.5 text-slate-600 transition hover:bg-slate-200 disabled:opacity-40" aria-label="Close DB Source">
            <XMarkIcon className="h-5 w-5" />
          </button>}
        </header>}

        <div className={embedded ? 'library-page-scroll-content p-3 pb-8 sm:p-6 sm:pb-10' : 'min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-6'}>
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
            <button type="button" onClick={() => { setSourceView('official'); setGenerated(null); }} className={`rounded-xl px-3 py-3 text-left transition sm:px-4 ${sourceView === 'official' ? 'bg-white text-cyan-800 shadow-sm' : 'text-slate-500'}`}>
              <span className="block text-sm font-black">Official Data</span>
              <span className="mt-0.5 block text-[10px] font-semibold">Browse and load saved questions</span>
            </button>
            <button type="button" onClick={() => { setSourceView('generator'); setGenerated(null); }} className={`rounded-xl px-3 py-3 text-left transition sm:px-4 ${sourceView === 'generator' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}>
              <span className="block text-sm font-black">Generator Input</span>
              <span className="mt-0.5 block text-[10px] font-semibold">Create from verified knowledge</span>
            </button>
          </div>

          {context && (
            <div className="mt-3 grid gap-2 rounded-2xl border border-cyan-100 bg-cyan-50/70 p-3 sm:grid-cols-3 sm:p-4">
              <div><div className="text-[10px] font-black uppercase tracking-wider text-cyan-700">Official textbook</div><div className="mt-1 text-sm font-black text-slate-900">{context.textbookPageCount}/10 pages</div></div>
              <div><div className="text-[10px] font-black uppercase tracking-wider text-cyan-700">Full chapter text</div><div className="mt-1 text-sm font-black text-slate-900">{context.textbookCharacterCount.toLocaleString()} characters</div></div>
              <div><div className="text-[10px] font-black uppercase tracking-wider text-cyan-700">Supplementary atoms</div><div className="mt-1 text-sm font-black text-slate-900">{context.knowledgeCount}</div></div>
            </div>
          )}

          <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
            <div className="grid min-w-0 gap-3 lg:grid-cols-[220px_1fr_auto] lg:items-end">
              <div className="min-w-0">
                <label className="mb-1.5 block text-[11px] font-black uppercase tracking-[0.14em] text-slate-500">Chapter 1–60</label>
                <div className="grid w-full min-w-0 grid-cols-[40px_minmax(0,1fr)_40px] gap-2">
                  <button type="button" onClick={() => setChapter((value) => Math.max(1, value - 1))} disabled={chapter === 1} className="rounded-xl border border-slate-200 text-sm font-black text-slate-500 disabled:opacity-30">‹</button>
                  <select value={chapter} onChange={(event) => setChapter(Number(event.target.value))} className="block w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-extrabold text-slate-800 outline-none focus:border-cyan-500">
                    {chapters.map((number) => <option key={number} value={number}>Chapter {number}</option>)}
                  </select>
                  <button type="button" onClick={() => setChapter((value) => Math.min(60, value + 1))} disabled={chapter === 60} className="rounded-xl border border-slate-200 text-sm font-black text-slate-500 disabled:opacity-30">›</button>
                </div>
              </div>

              <div className="min-w-0">
                <div className="mb-1.5 text-[11px] font-black uppercase tracking-[0.14em] text-slate-500">Skill</div>
                <div className="flex flex-wrap gap-2">
                  {skills.map((item) => (
                    <button key={item.id} type="button" onClick={() => setSkill(item.id)} className={`shrink-0 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition ${skill === item.id ? 'border-cyan-200 bg-cyan-50 text-cyan-800' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}>
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <button type="button" onClick={loadSource} disabled={loading || generating} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-extrabold text-slate-700 disabled:opacity-40">
                <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
          </div>

          {sourceView === 'official' ? (
            <div className="mt-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-sm font-black text-slate-900">Official question list</div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-500">{loading ? 'Loading…' : `${filteredQuestions.length} question${filteredQuestions.length === 1 ? '' : 's'} in Chapter ${chapter} · ${skills.find((item) => item.id === skill)?.label}`}</div>
                </div>
                <label className="relative block w-full sm:max-w-xs">
                  <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Filter questions…" className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-9 pr-3 text-sm font-semibold outline-none focus:border-cyan-500" />
                </label>
              </div>

              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                {!loading && filteredQuestions.map((item) => (
                  <article key={item.id} className="flex min-h-44 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-[10px] font-black uppercase tracking-[0.14em] text-cyan-700">{item.contentId || item.id}</div>
                        <h3 className="mt-2 line-clamp-3 text-sm font-extrabold leading-relaxed text-slate-900">{item.questionText || item.title || 'Untitled question'}</h3>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[9px] font-black uppercase text-slate-500">{item.status || 'saved'}</span>
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                      <div className="text-[10px] font-bold text-slate-400">{item.verificationStatus || 'database'} · {item.questionFamily || item.skill}</div>
                      <button type="button" onClick={() => selectQuestion(item)} className="flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-950 px-3 py-2.5 text-xs font-extrabold text-white">
                        <DocumentArrowDownIcon className="h-4 w-4" /> Select & Load
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {!loading && filteredQuestions.length === 0 && !message && (
                <div className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center text-sm font-bold text-slate-500">
                  No matching questions found. Change the chapter or skill, or use Generator Input to create one.
                </div>
              )}

              {generated && (
                <div className="mt-4 rounded-2xl border border-cyan-100 bg-slate-100/70 p-3 sm:p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-black text-slate-900">Selected card preview</div>
                      <div className="text-xs font-semibold text-slate-500">Loaded into Generator and ready for Content Bank</div>
                    </div>
                    <button type="button" onClick={() => setGenerated(null)} className="rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-slate-600 shadow-sm">Clear</button>
                  </div>
                  <ResponsiveCardPreview content={generated} />
                  <button type="button" onClick={openContentBank} className="mt-3 w-full rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-extrabold text-emerald-700">Open Content Bank & Save Draft</button>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-cyan-50 p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white"><SparklesIcon className="h-5 w-5" /></div>
                  <div>
                    <div className="text-base font-black text-slate-950">Generate from Official Data</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-500">The generator receives the complete official chapter text plus verified supplementary knowledge.</div>
                  </div>
                </div>

                <div className="mt-4 rounded-2xl border border-white bg-white/80 p-4">
                  <div className="text-sm font-extrabold text-slate-900">{context?.chapter.title_ko || `Chapter ${chapter}`}</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="rounded-full bg-cyan-50 px-3 py-1.5 text-[10px] font-black text-cyan-800">{context?.textbookPageCount ?? 0}/10 official pages</span>
                    <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-[10px] font-black text-indigo-700">{context?.textbookCharacterCount?.toLocaleString() ?? 0} characters</span>
                    <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-black text-slate-500">{context?.knowledgeCount ?? 0} supplementary atoms</span>
                    {Object.entries(context?.typeCounts || {}).slice(0, 5).map(([type, count]) => <span key={type} className="rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-black text-slate-500">{type}: {count}</span>)}
                  </div>
                </div>

                <button type="button" onClick={generating ? cancelGeneration : generate} disabled={loading || (!generating && !context?.ready)} className={`mt-4 flex w-full items-center justify-center gap-2 px-5 py-4 text-sm font-extrabold ${generating ? 'border-2 border-rose-600 bg-transparent text-rose-700' : 'bg-slate-950 text-white disabled:cursor-not-allowed disabled:bg-slate-300'}`}>
                  <SparklesIcon className={`h-5 w-5 ${generating ? 'animate-pulse' : ''}`} />
                  {generating ? 'Cancel generation' : `Generate ${skills.find((item) => item.id === skill)?.label}`}
                </button>

                {logs.length > 0 && (
                  <div className="mt-4 grid gap-2">
                    {logs.map((log, index) => (
                      <div key={log.step} className="flex items-center gap-3 rounded-xl border border-white bg-white/80 px-3 py-2 text-xs font-bold text-slate-600">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-[10px] font-black text-indigo-600">{log.status === 'done' ? '✓' : index + 1}</span>
                        <span className="min-w-0 flex-1 truncate">{log.step}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-1 text-[9px] font-black text-slate-400">{log.model}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-100/70 p-3 sm:p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-black text-slate-900">Card preview</div>
                    <div className="text-xs font-semibold text-slate-500">Actual output template, scaled only for preview</div>
                  </div>
                  {generated && <button type="button" onClick={() => setGenerated(null)} className="rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-slate-600 shadow-sm">Clear</button>}
                </div>
                {generated ? <ResponsiveCardPreview content={generated} /> : <div className="flex min-h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-center text-sm font-bold text-slate-400">Generated or selected content will appear here without covering the controls.</div>}
                {generated && <button type="button" onClick={openContentBank} className="mt-3 w-full rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-extrabold text-emerald-700">Open Content Bank & Save Draft</button>}
              </div>
            </div>
          )}

          {message && (
            <div className={`mt-4 rounded-2xl p-3 text-sm font-bold ${message.includes('Loaded') || message.startsWith('Generated') ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
              <div>{message}</div>
              {message.toLowerCase().includes('admin login') && <button type="button" onClick={() => openSettings('account')} className="mt-2 rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-slate-700 shadow-sm">Open Admin Settings</button>}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
