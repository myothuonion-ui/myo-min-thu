import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowPathIcon, BookOpenIcon, CheckCircleIcon, PaperAirplaneIcon, SparklesIcon } from '@heroicons/react/24/solid';
import { generateFlashcardContent, type LogEntry } from '../services/geminiService';
import { generateListeningContent } from '../services/listeningService';
import { getChapterGenerationContext, type ChapterContextResult, type DatabaseGenerationSkill } from '../services/chapterKnowledgeService';
import { getBrainLevel, getProviderSettings, hasConfiguredTextProvider, onAppSettingsChanged, setBrainLevel, type BrainLevel } from '../services/appSettingsService';
import { startLibraryQuickAutoSend, startLibraryRangeAutoSend, type TelegramQuestionCounts, type TelegramQuestionType } from '../services/telegramAutomationService';
import { StudioSelect } from './StudioSelect';
import { buildDeterministicDigest, sliceDigestForSkill } from '../supabase/functions/_shared/exam-brain';
import type { FlashcardContent } from '../types';

const chapters = Array.from({ length: 60 }, (_, index) => index + 1);
const skills: { id: DatabaseGenerationSkill; label: string }[] = [
  { id: 'vocab', label: 'Vocabulary' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'blank', label: 'Blank Q' },
  { id: 'reading', label: 'Reading Q' },
  { id: 'listening', label: 'Listening' },
];

function selectedContext(context: ChapterContextResult, includeTextbook: boolean, includeKnowledge: boolean) {
  const digest = buildDeterministicDigest(
    context.chapter.chapter_number,
    context.chapter.title_ko,
    includeTextbook ? context.textbookPages : [],
    includeKnowledge ? context.items : [],
  );
  const sliced = sliceDigestForSkill(digest, context.skill);
  return [
    `EPS-TOPIK Chapter ${context.chapter.chapter_number}: ${context.chapter.title_ko}`,
    `Requested skill: ${context.skill}`,
    'Create one original EPS-TOPIK UBT practice item using ONLY this compact chapter harness. Keep explanation_mm to 1 concise Myanmar sentence (<= 140 chars) for JSON/DB storage only.',
    sliced,
  ].join('\n\n');
}

export const DatabaseSourcePanel: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const [chapter, setChapter] = useState(1);
  const [skill, setSkill] = useState<DatabaseGenerationSkill>('reading');
  const [includeTextbook, setIncludeTextbook] = useState(true);
  const [includeKnowledge, setIncludeKnowledge] = useState(true);
  const [context, setContext] = useState<ChapterContextResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [sendingTelegram, setSendingTelegram] = useState(false);
  const [libraryMode, setLibraryMode] = useState<'single' | 'range'>('single');
  const [rangeFrom, setRangeFrom] = useState(1);
  const [rangeTo, setRangeTo] = useState(3);
  const [rangeCounts, setRangeCounts] = useState<TelegramQuestionCounts>({
    reading: 2,
    blank: 2,
    vocab: 1,
    grammar: 0,
    listening: 0,
  });
  const [brainLevel, setBrainLevelState] = useState<BrainLevel>(() => getBrainLevel());
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const generationRun = useRef(0);

  const loadSource = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    try {
      setContext(await getChapterGenerationContext(chapter, skill));
    } catch (error: any) {
      setContext(null);
      setMessage(error?.message || 'Unable to load the selected chapter source.');
    } finally {
      setLoading(false);
    }
  }, [chapter, skill]);

  useEffect(() => { loadSource(); }, [loadSource]);

  useEffect(() => onAppSettingsChanged(() => {
    setBrainLevelState(getBrainLevel());
  }), []);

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
    if (generating || (!includeTextbook && !includeKnowledge)) return;
    const run = ++generationRun.current;
    setGenerating(true);
    setMessage(null);
    setLogs([]);
    try {
      const settings = getProviderSettings();
      if (!hasConfiguredTextProvider(settings)) throw new Error('Save an AI provider API key in Settings first.');
      const fresh = await getChapterGenerationContext(chapter, skill);
      setContext(fresh);
      if (includeTextbook && fresh.textbookPages.length === 0) throw new Error(`Chapter ${chapter} has no official textbook source available.`);
      if (includeKnowledge && fresh.items.length === 0) throw new Error(`Chapter ${chapter} has no verified knowledge available.`);
      const source = selectedContext(fresh, includeTextbook, includeKnowledge);
      const report = (entry: LogEntry) => { if (run === generationRun.current) addLog(entry); };
      let result: FlashcardContent;
      if (skill === 'listening') {
        result = await generateListeningContent(source, null, settings.geminiApiKey, settings.glmApiKey, settings.nvidiaModel, report);
      } else {
        result = await generateFlashcardContent(source, skill, null, [], settings.geminiApiKey, settings.glmApiKey, settings.nvidiaModel, settings.cloudflareAccountId, settings.cloudflareApiToken, report, brainLevel);
      }
      Object.assign(result as any, {
        source_mode: 'database',
        source_chapter: chapter,
        source_knowledge_count: includeKnowledge ? fresh.knowledgeCount : 0,
        source_textbook_page_count: includeTextbook ? fresh.textbookPageCount : 0,
        source_chapter_title: fresh.chapter.title_ko,
      });
      if (run !== generationRun.current) return;
      window.dispatchEvent(new CustomEvent('topik:suggest-chapter', { detail: chapter }));
      window.dispatchEvent(new CustomEvent('topik:load-generator-content', { detail: result }));
    } catch (error: any) {
      if (run === generationRun.current) setMessage(error?.message || 'Generator Input failed.');
    } finally {
      if (run === generationRun.current) setGenerating(false);
    }
  };

  const cancelGeneration = () => {
    generationRun.current += 1;
    setGenerating(false);
    setLogs([]);
    setMessage('Generation cancelled. Your source choices were kept.');
  };

  const quickAutoSend = async () => {
    if (sendingTelegram || generating || (!includeTextbook && !includeKnowledge)) return;
    setSendingTelegram(true);
    setMessage('Sending Library Template question directly to Telegram...');
    try {
      await startLibraryQuickAutoSend({
        chapter,
        skill,
        brainLevel,
        includeTextbook,
        includeKnowledge,
      });
      setMessage(`Auto-Send queued Chapter ${chapter} (${skills.find((s) => s.id === skill)?.label} · ${brainLevel.toUpperCase()}) using Original Library Template.`);
    } catch (error: any) {
      setMessage(error?.message || 'Telegram Auto-Send failed.');
    } finally {
      setSendingTelegram(false);
    }
  };

  const adjustRangeCount = (key: TelegramQuestionType, delta: number) => {
    setRangeCounts((prev) => ({ ...prev, [key]: Math.max(0, Math.min(20, (prev[key] || 0) + delta)) }));
  };

  const rangeChapterStart = Math.min(rangeFrom, rangeTo);
  const rangeChapterEnd = Math.max(rangeFrom, rangeTo);
  const rangeChapterCount = rangeChapterEnd - rangeChapterStart + 1;
  const rangePerChapter = (Object.values(rangeCounts) as number[]).reduce((sum, n) => sum + n, 0);
  const rangeTotalQuestions = rangeChapterCount * rangePerChapter;

  const sendLibraryRange = async () => {
    if (sendingTelegram || generating || rangeTotalQuestions < 1 || (!includeTextbook && !includeKnowledge)) return;
    setSendingTelegram(true);
    setMessage(`Starting Library Range Auto-Send (${rangeTotalQuestions} Q · Ch ${rangeChapterStart}–${rangeChapterEnd})…`);
    try {
      const result = await startLibraryRangeAutoSend({
        fromChapter: rangeChapterStart,
        toChapter: rangeChapterEnd,
        counts: rangeCounts,
        brainLevel,
        includeTextbook,
        includeKnowledge,
      });
      setMessage(`Auto-Send queued (${result.run.requestedCount || rangeTotalQuestions} Q · Ch ${rangeChapterStart}–${rangeChapterEnd} · ${brainLevel.toUpperCase()} · Original Library Poster).`);
    } catch (error: any) {
      setMessage(error?.message || 'Library Range Auto-Send failed.');
    } finally {
      setSendingTelegram(false);
    }
  };

  const chapterOptions = chapters.map((number) => ({ value: String(number), label: `Chapter ${number}` }));

  return (
    <div className={embedded ? 'library-page-scroll-content p-3 pb-8 sm:p-6 sm:pb-10' : 'p-3 sm:p-6'} role="region" aria-label="Generator Input">
      <header className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xl font-black text-slate-950"><BookOpenIcon className="h-6 w-6 text-[#c8664a]" /> Generator Input</div>
            <p className="mt-1 text-xs font-semibold text-slate-500">Generate a new editable question from official textbook text, verified knowledge, or both.</p>
          </div>
          <div className="ink-brain-pill" role="tablist" aria-label="Library mode">
            <button
              type="button"
              role="tab"
              aria-selected={libraryMode === 'single'}
              onClick={() => setLibraryMode('single')}
              className={`ink-brain-btn ${libraryMode === 'single' ? 'is-active' : ''}`}
            >
              Single Generate
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={libraryMode === 'range'}
              onClick={() => setLibraryMode('range')}
              className={`ink-brain-btn ${libraryMode === 'range' ? 'is-active' : ''}`}
            >
              Range Auto-Send
            </button>
          </div>
        </div>
      </header>

      {libraryMode === 'single' ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid min-w-0 gap-4 lg:grid-cols-[220px_1fr_auto] lg:items-end">
            <div className="min-w-0">
              <label className="mb-1.5 block text-[11px] font-black uppercase tracking-[0.14em] text-slate-500">Chapter 1–60</label>
              <div className="grid grid-cols-[40px_minmax(0,1fr)_40px] gap-2">
                <button type="button" onClick={() => setChapter((value) => Math.max(1, value - 1))} disabled={chapter === 1} className="rounded-xl border border-slate-200 font-black disabled:opacity-30">‹</button>
                <StudioSelect
                  ariaLabel="Chapter 1–60"
                  value={String(chapter)}
                  onChange={(val) => setChapter(Number(val))}
                  options={chapterOptions}
                />
                <button type="button" onClick={() => setChapter((value) => Math.min(60, value + 1))} disabled={chapter === 60} className="rounded-xl border border-slate-200 font-black disabled:opacity-30">›</button>
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-[11px] font-black uppercase tracking-[0.14em] text-slate-500">Skill</div>
              <div className="flex flex-wrap gap-2">
                {skills.map((item) => <button key={item.id} type="button" onClick={() => setSkill(item.id)} className={`rounded-xl border px-3 py-2.5 text-xs font-extrabold ${skill === item.id ? 'border-[#277b62] bg-[#e3f1e7] text-[#1c604e]' : 'border-slate-200 bg-white text-slate-500'}`}>{item.label}</button>)}
              </div>
            </div>
            <button type="button" onClick={loadSource} disabled={loading || generating} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-xs font-extrabold disabled:opacity-40"><ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh</button>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Brain Level</span>
            <div className="ink-brain-pill" role="group" aria-label="Library Brain Level">
              {(['normal', 'medium', 'hard'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setBrainLevelState(setBrainLevel(lvl))}
                  className={`ink-brain-btn ${brainLevel === lvl ? 'is-active' : ''}`}
                >
                  {lvl === 'normal' ? 'Normal' : lvl === 'medium' ? 'Medium' : 'Hard'}
                </button>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-slate-500">From chapter</span>
              <StudioSelect
                ariaLabel="From chapter"
                value={String(rangeFrom)}
                onChange={(val) => setRangeFrom(Number(val))}
                options={chapterOptions}
              />
            </div>
            <div>
              <span className="mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-slate-500">To chapter</span>
              <StudioSelect
                ariaLabel="To chapter"
                value={String(rangeTo)}
                onChange={(val) => setRangeTo(Number(val))}
                options={chapterOptions}
              />
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Questions per chapter</span>
              <span className="rounded-full bg-[#e3f1e7] px-2.5 py-0.5 text-xs font-extrabold text-[#1c604e]">{rangePerChapter} Q/ch</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {skills.map((item) => {
                const count = rangeCounts[item.id] || 0;
                return (
                  <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#f5f7f3] px-2.5 py-2">
                    <span className="text-xs font-bold text-slate-800">{item.label}</span>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => adjustRangeCount(item.id, -1)} className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs font-black text-slate-700">-</button>
                      <span className="w-4 text-center text-xs font-black text-slate-900">{count}</span>
                      <button type="button" onClick={() => adjustRangeCount(item.id, 1)} className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs font-black text-slate-700">+</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Brain Level</span>
            <div className="ink-brain-pill" role="group" aria-label="Range Brain Level">
              {(['normal', 'medium', 'hard'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setBrainLevelState(setBrainLevel(lvl))}
                  className={`ink-brain-btn ${brainLevel === lvl ? 'is-active' : ''}`}
                >
                  {lvl === 'normal' ? 'Normal' : lvl === 'medium' ? 'Medium' : 'Hard'}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="mt-4 grid gap-3 sm:grid-cols-2">
        {[
          { checked: includeTextbook, set: setIncludeTextbook, title: 'Official textbook', detail: context ? `${context.textbookPageCount} source pages available` : 'Complete chapter source text' },
          { checked: includeKnowledge, set: setIncludeKnowledge, title: 'Verified knowledge', detail: context ? `${context.knowledgeCount} reviewed knowledge items available` : 'Reviewed supplemental knowledge' },
        ].map((source) => (
          <button key={source.title} type="button" onClick={() => source.set(!source.checked)} aria-pressed={source.checked} className={`flex items-start gap-3 rounded-2xl border p-4 text-left ${source.checked ? 'border-[#277b62] bg-[#e3f1e7]/50' : 'border-slate-200 bg-white opacity-65'}`}>
            <CheckCircleIcon className={`mt-0.5 h-5 w-5 shrink-0 ${source.checked ? 'text-[#277b62]' : 'text-slate-300'}`} />
            <span><span className="block text-sm font-black text-slate-900">{source.title}</span><span className="mt-1 block text-xs font-semibold text-slate-500">{source.detail}</span></span>
          </button>
        ))}
      </section>

      {libraryMode === 'single' ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={generating ? cancelGeneration : generate} disabled={loading || sendingTelegram || (!includeTextbook && !includeKnowledge)} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#163b38] px-5 py-4 text-sm font-extrabold text-white disabled:bg-slate-300">
            <SparklesIcon className="h-5 w-5" /> {generating ? 'Cancel generation' : `Generate ${skills.find((item) => item.id === skill)?.label}`}
          </button>
          <button type="button" onClick={() => void quickAutoSend()} disabled={loading || generating || sendingTelegram || (!includeTextbook && !includeKnowledge)} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#277b62] px-5 py-4 text-sm font-extrabold text-white disabled:bg-slate-300">
            <PaperAirplaneIcon className="h-5 w-5" /> {sendingTelegram ? 'Auto-Sending…' : 'Auto-Send (Library Template)'}
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#b9dbc4] bg-[#e3f1e7] px-3.5 py-2.5 text-xs font-extrabold text-[#1c604e]">
            <span>Ch {rangeChapterStart}–{rangeChapterEnd} ({rangeChapterCount} Ch) × {rangePerChapter} Q = {rangeTotalQuestions} Questions</span>
            <span>Original Library Poster · 1-by-1</span>
          </div>
          <button
            type="button"
            onClick={() => void sendLibraryRange()}
            disabled={sendingTelegram || generating || rangeTotalQuestions < 1 || (!includeTextbook && !includeKnowledge)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#277b62] px-5 py-4 text-sm font-extrabold text-white shadow-sm disabled:bg-slate-300"
          >
            <PaperAirplaneIcon className="h-5 w-5" />
            {sendingTelegram ? 'Auto-Sending Range…' : `Start Library Auto-Send (${rangeTotalQuestions} Q · Back-to-Back)`}
          </button>
        </div>
      )}

      {logs.length > 0 && <div className="mt-4 grid gap-2 sm:grid-cols-2">{logs.map((log) => <div key={log.step} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600"><span className="mr-2 text-[#277b62]">{log.status === 'done' ? '✓' : '•'}</span>{log.step}<span className="ml-2 text-xs text-slate-400">{log.model}</span></div>)}</div>}
      {message && <div className={`mt-4 rounded-xl px-4 py-3 text-sm font-bold ${/queued|sending/i.test(message) && !/fail|error|unable|required/i.test(message) ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{message}{message.toLowerCase().includes('login required') && <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('topik:open-settings', { detail: 'account' }))} className="mt-3 block rounded-lg bg-white px-3 py-2 text-xs font-extrabold text-rose-700">Open Settings & Sign In</button>}</div>}
      <p className="mt-4 text-center text-[11px] font-semibold text-slate-500">The generated question opens in Create for editing before card render, database save, or export.</p>
    </div>
  );
};
