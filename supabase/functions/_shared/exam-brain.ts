// Unified EPS-TOPIK Exam Brain & 3-Tier Context Harness.
// Runtime-agnostic TypeScript module shared by Vite frontend and Supabase Deno functions.

export type BrainLevel = 'normal' | 'medium' | 'hard';
export type ExamSkill = 'vocab' | 'grammar' | 'blank' | 'reading' | 'listening';

export interface ChapterDigest {
  chapter: number;
  title_ko: string;
  core_vocab: string[];
  core_grammar: string[];
  key_facts: string[];
  workplace_scenarios: string[];
  source_hash: string;
}

export const BRAIN_LEVELS: readonly BrainLevel[] = ['normal', 'medium', 'hard'] as const;

export function normalizeBrainLevel(value: unknown): BrainLevel {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (normalized === 'normal' || normalized === 'easy') return 'normal';
  if (normalized === 'hard') return 'hard';
  return 'medium';
}

export function normalizedTemperatureFor(level: BrainLevel, isQa = false): number {
  if (isQa) return 0.1;
  if (level === 'normal') return 0.25;
  if (level === 'hard') return 0.35;
  return 0.3;
}

export const STATIC_EXAM_SYSTEM_PREFIX = [
  'You are the MT EPS TOPIK official exam creator for Myanmar learners.',
  'OUTPUT CONTRACT: Return strictly valid JSON only without markdown fences.',
  'STANDARD: Follow authentic Korean HRD Korea EPS-TOPIK UBT style.',
  'OPTIONS CONTRACT: Exactly 4 distinct Korean choices, 1 unambiguous correct answer, 3 plausible same-part-of-speech distractors.',
  'EXPLANATION POLICY: Write explanation_mm as a single short Myanmar summary sentence (<= 140 chars) for database storage only.',
].join('\n');

export const BRAIN_LEVEL_RUBRIC: Record<BrainLevel, string> = {
  normal: [
    'DIFFICULTY = NORMAL (Foundation Textbook Level):',
    '- Use direct high-frequency vocabulary and grammar taught in the chapter.',
    '- Keep sentences short, literal, and straightforward (1-3 clear clauses).',
    '- Distractors should be cleanly distinguishable once the core word/grammar is known.',
  ].join('\n'),
  medium: [
    'DIFFICULTY = MEDIUM (Official EPS-TOPIK UBT Standard):',
    '- Follow standard UBT exam length and practical workplace/daily scenarios.',
    '- Paraphrase the correct answer instead of copying passage phrasing verbatim.',
    '- Use plausible same-form distractors (common learner confusions in particles, tense, or near-synonyms).',
  ].join('\n'),
  hard: [
    'DIFFICULTY = HARD (Challenging EPS-TOPIK UBT Tier):',
    '- Test subtle inference, actor/time/quantity traps, conditional/causal nuance, or negative polarity (다른 것 / 아닌 것).',
    '- Build workplace rules/notices/dialogues where all 4 choices share similar Korean register and length.',
    '- Eliminate obvious elimination clues; make 3 distractors subtle semantic or factual near-misses.',
  ].join('\n'),
};

export const GOLDEN_EXAMPLES: Record<ExamSkill, string> = {
  vocab: '{"type":"vocab","title":"다음 단어와 비슷한 말은 무엇입니까?","question_text":"작업 시작 전에 안전모를 반드시 <u>착용하다</u>.","options":[{"id":1,"text":"쓰다"},{"id":2,"text":"벗다"},{"id":3,"text":"빌리다"},{"id":4,"text":"고치다"}],"correct_option":1,"correct_answer":"쓰다","explanation_mm":"착용하다 သည် ဝတ်ဆင်သည် (쓰다) နှင့် အဓိပ္ပာယ်တူသည်။"}',
  grammar: '{"type":"grammar","title":"빈칸에 들어갈 알맞은 문법을 고르십시오.","question_text":"위험하니까 기계를 만지기 전에 전원을 --------.","options":[{"id":1,"text":"꺼야 합니다"},{"id":2,"text":"켜야 합니다"},{"id":3,"text":"꺼도 됩니다"},{"id":4,"text":"끄지 맙시다"}],"correct_option":1,"correct_answer":"꺼야 합니다","explanation_mm":"စက်မကိုင်မီ မီးပိတ်ရမည် (-아야/어야 합니다) ဟု ဖော်ပြသည်။"}',
  blank: '{"type":"blank","title":"빈칸에 들어갈 가장 알맞은 것을 고르십시오.","question_text":"소음이 심한 작업장에서는 귀를 보호하기 위해 --------을/를 착용해야 합니다.","options":[{"id":1,"text":"귀마개"},{"id":2,"text":"보안경"},{"id":3,"text":"안전화"},{"id":4,"text":"안전모"}],"correct_option":1,"correct_answer":"귀마개","explanation_mm":"ဆူညံသံများသောနေရာတွင် နားအကာ (귀마개) တပ်ရသည်။"}',
  reading: '{"type":"reading","title":"다음 글을 읽고 내용과 같은 것을 고르십시오.","passage":"기숙사에서는 밤 11시 이후에 큰 소리로 이야기하면 안 됩니다. 또한 방 안에서 음식을 요리하는 것도 금지되어 있습니다.","question_text":"기숙사 규칙으로 맞는 것은 무엇입니까?","options":[{"id":1,"text":"밤 11시 이후에는 조용히 해야 합니다."},{"id":2,"text":"방 안에서 간단한 요리를 할 수 있습니다."},{"id":3,"text":"아침에는 큰 소리로 이야기해야 합니다."},{"id":4,"text":"기숙사 규칙은 정해져 있지 않습니다."}],"correct_option":1,"correct_answer":"밤 11시 이후에는 조용히 해야 합니다.","explanation_mm":"ည ၁၁ နာရီနောက်ပိုင်း တိတ်ဆိတ်စွာနေရမည်ဟု စည်းကမ်းပါရှိသည်။"}',
  listening: '{"type":"listening","title":"다음을 듣고 내용과 관계있는 것을 고르십시오.","question_text":"남자는 지금 무엇을 하려고 합니까?","transcript_kr":"Woman: 반장님, 이 상자를 어디로 옮길까요?\\nMan: 저기 지게차 옆에 조심히 내려놓으세요.","speaker_mode":"double","options":[{"id":1,"text":"상자를 내려놓으라고 지시한다."},{"id":2,"text":"지게차를 새로 수리한다."},{"id":3,"text":"상자를 집으로 가져간다."},{"id":4,"text":"반장님께 전화를 건다."}],"correct_option":1,"correct_answer":"상자를 내려놓으라고 지시한다.","explanation_mm":"အမျိုးသားက ပစ္စည်းပုံးကို ချထားရန် ညွှန်ကြားနေသည်။"}',
};

export function computeSimpleSourceHash(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ code, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function cleanLine(value: unknown, maxLen = 140): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function pushUnique(target: string[], candidate: string, limit: number, seen: Set<string>) {
  if (target.length >= limit) return;
  const cleaned = cleanLine(candidate, 140);
  if (!cleaned || cleaned.length < 2) return;
  const key = cleaned.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  target.push(cleaned);
}

export function buildDeterministicDigest(
  chapter: number,
  titleKo: string,
  textbookPages: Array<{ section_type?: string; content_text?: string }>,
  knowledgeItems: Array<{ knowledge_type?: string; label_ko?: string; content_ko?: string; content_mm?: string }>,
  sourceHash?: string,
): ChapterDigest {
  const core_vocab: string[] = [];
  const core_grammar: string[] = [];
  const key_facts: string[] = [];
  const workplace_scenarios: string[] = [];
  const seen = new Set<string>();

  for (const item of knowledgeItems) {
    const kType = String(item?.knowledge_type || '').toLowerCase();
    const label = cleanLine(item?.label_ko, 48);
    const body = cleanLine(item?.content_ko || item?.content_mm, 100);
    const entry = label && body && body !== label ? `${label}: ${body}` : (label || body);
    if (!entry) continue;
    if (kType.includes('vocab') || kType.includes('word')) {
      pushUnique(core_vocab, entry, 18, seen);
    } else if (kType.includes('grammar')) {
      pushUnique(core_grammar, entry, 10, seen);
    } else if (kType.includes('dialog') || kType.includes('scenario') || kType.includes('culture')) {
      pushUnique(workplace_scenarios, entry, 6, seen);
    } else {
      pushUnique(key_facts, entry, 12, seen);
    }
  }

  for (const page of textbookPages) {
    const sec = String(page?.section_type || '').toLowerCase();
    const rawText = String(page?.content_text || '').replace(/\r\n?/g, '\n');
    const lines = rawText
      .split(/\n+|(?<=[.?!])\s+/)
      .map((line) => cleanLine(line, 130))
      .filter((line) => line.length >= 4 && /[\uAC00-\uD7AF]/.test(line));

    for (const line of lines) {
      if (sec.includes('vocab') || sec.includes('word')) {
        pushUnique(core_vocab, line, 18, seen);
      } else if (sec.includes('grammar')) {
        pushUnique(core_grammar, line, 10, seen);
      } else if (sec.includes('dialogue') || sec.includes('conversation') || sec.includes('listen')) {
        pushUnique(workplace_scenarios, line, 6, seen);
      } else {
        pushUnique(key_facts, line, 12, seen);
      }
      if (
        core_vocab.length >= 18 &&
        core_grammar.length >= 10 &&
        key_facts.length >= 12 &&
        workplace_scenarios.length >= 6
      ) {
        break;
      }
    }
  }

  // Fallback cross-fill if a textbook didn't categorize section_type cleanly
  if (!core_vocab.length && key_facts.length) {
    core_vocab.push(...key_facts.slice(0, 6));
  }
  if (!workplace_scenarios.length && key_facts.length) {
    workplace_scenarios.push(...key_facts.slice(0, 4));
  }

  const hash = sourceHash || computeSimpleSourceHash(
    JSON.stringify([chapter, titleKo, textbookPages.map((p) => p.content_text), knowledgeItems.map((k) => [k.label_ko, k.content_ko])]),
  );

  return {
    chapter,
    title_ko: cleanLine(titleKo || `Chapter ${chapter}`, 80),
    core_vocab,
    core_grammar,
    key_facts,
    workplace_scenarios,
    source_hash: hash,
  };
}

function formatRecentMemory(recentMemory?: string[]): string {
  if (!recentMemory?.length) return '';
  const items = recentMemory
    .map((m) => cleanLine(m, 36))
    .filter(Boolean)
    .slice(0, 20);
  if (!items.length) return '';
  return `AVOID REPEATING (already tested): ${items.join(' | ').slice(0, 300)}`;
}

export function sliceDigestForSkill(
  digest: ChapterDigest,
  skill: ExamSkill,
  recentMemory?: string[],
): string {
  const parts: string[] = [`CHAPTER ${digest.chapter}: ${digest.title_ko}`];
  if (skill === 'vocab') {
    if (digest.core_vocab.length) parts.push(`VOCAB: ${digest.core_vocab.slice(0, 18).join(' ; ')}`);
    if (digest.workplace_scenarios.length) parts.push(`CONTEXT: ${digest.workplace_scenarios.slice(0, 3).join(' / ')}`);
  } else if (skill === 'grammar') {
    if (digest.core_grammar.length) parts.push(`GRAMMAR: ${digest.core_grammar.slice(0, 10).join(' ; ')}`);
    if (digest.core_vocab.length) parts.push(`VOCAB: ${digest.core_vocab.slice(0, 8).join(' ; ')}`);
  } else if (skill === 'blank') {
    if (digest.core_vocab.length) parts.push(`VOCAB: ${digest.core_vocab.slice(0, 12).join(' ; ')}`);
    if (digest.core_grammar.length) parts.push(`GRAMMAR: ${digest.core_grammar.slice(0, 8).join(' ; ')}`);
    if (digest.key_facts.length) parts.push(`FACTS: ${digest.key_facts.slice(0, 6).join(' / ')}`);
  } else if (skill === 'listening') {
    if (digest.workplace_scenarios.length) parts.push(`SCENARIOS: ${digest.workplace_scenarios.slice(0, 6).join(' / ')}`);
    if (digest.core_vocab.length) parts.push(`VOCAB: ${digest.core_vocab.slice(0, 10).join(' ; ')}`);
    if (digest.core_grammar.length) parts.push(`GRAMMAR: ${digest.core_grammar.slice(0, 6).join(' ; ')}`);
  } else {
    // reading
    if (digest.key_facts.length) parts.push(`FACTS: ${digest.key_facts.slice(0, 10).join(' / ')}`);
    if (digest.workplace_scenarios.length) parts.push(`SCENARIOS: ${digest.workplace_scenarios.slice(0, 5).join(' / ')}`);
    if (digest.core_vocab.length) parts.push(`VOCAB: ${digest.core_vocab.slice(0, 10).join(' ; ')}`);
  }

  const memoryLine = formatRecentMemory(recentMemory);
  if (memoryLine) parts.push(memoryLine);
  return parts.join('\n').slice(0, 2200);
}

export function sliceDigestForSkills(
  digest: ChapterDigest,
  skills: ExamSkill[],
  recentMemory?: string[],
): string {
  const unique = [...new Set(skills)];
  if (unique.length === 1) return sliceDigestForSkill(digest, unique[0], recentMemory);
  const parts: string[] = [`CHAPTER ${digest.chapter}: ${digest.title_ko}`];
  if (digest.core_vocab.length) parts.push(`VOCAB: ${digest.core_vocab.slice(0, 14).join(' ; ')}`);
  if (digest.core_grammar.length) parts.push(`GRAMMAR: ${digest.core_grammar.slice(0, 8).join(' ; ')}`);
  if (digest.key_facts.length) parts.push(`FACTS: ${digest.key_facts.slice(0, 8).join(' / ')}`);
  if (digest.workplace_scenarios.length) parts.push(`SCENARIOS: ${digest.workplace_scenarios.slice(0, 4).join(' / ')}`);
  const memoryLine = formatRecentMemory(recentMemory);
  if (memoryLine) parts.push(memoryLine);
  return parts.join('\n').slice(0, 2400);
}

export function buildUnifiedBatchPrompt(params: {
  chapter: number;
  difficulty: unknown;
  planInstruction: string;
  slicedContext: string;
  primarySkill?: ExamSkill;
}): string {
  const level = normalizeBrainLevel(params.difficulty);
  const sampleSkill = params.primarySkill || 'reading';
  return `${STATIC_EXAM_SYSTEM_PREFIX}

${BRAIN_LEVEL_RUBRIC[level]}

TASK FOR CHAPTER ${params.chapter}:
${params.planInstruction}

FORMAT RULES:
- Return JSON object ONLY: {"questions":[...]}.
- type must be one of vocab, grammar, blank, reading, listening.
- Exactly 4 distinct Korean choices in options: [{"id":1,"text":"..."},...,{"id":4,"text":"..."}].
- correct_option is integer 1..4 and correct_answer equals that choice text.
- For blank, question_text or passage MUST contain "--------".
- For reading, include passage.
- For listening, include transcript_kr and speaker_mode ("single" or "double" with Man:/Woman: turns).
- Length limits: question_text <= 220 chars, each option <= 90 chars, passage/transcript <= 650 chars.
- Keep explanation_mm concise (<= 140 chars in Myanmar, single sentence, stored in DB only).
- Do not copy textbook sentences verbatim; craft realistic original UBT exam items.

GOLDEN EXAMPLE (${sampleSkill}):
${GOLDEN_EXAMPLES[sampleSkill]}

COMPACT CHAPTER CONTEXT HARNESS:
${params.slicedContext}`;
}

export function buildUnifiedSinglePrompt(params: {
  skill: ExamSkill;
  difficulty: unknown;
  contextText: string;
  cardFitContract: string;
  formatSpec: string;
}): string {
  const level = normalizeBrainLevel(params.difficulty);
  return `${STATIC_EXAM_SYSTEM_PREFIX}

${BRAIN_LEVEL_RUBRIC[level]}

${params.cardFitContract}

GOLDEN REFERENCE EXAMPLE (${params.skill}):
${GOLDEN_EXAMPLES[params.skill]}

INPUT CONTEXT:
${params.contextText}

REQUIRED JSON FORMAT:
${params.formatSpec}

Output strictly valid JSON only.`;
}

function normalizeChoiceText(value: unknown): string {
  return String(value ?? '').replace(/^[①②③④1-4][.)\s-]*/, '').replace(/\s+/g, ' ').trim();
}

export function validateExamQuestionCode(
  raw: any,
  recentFingerprints?: string[],
): { ok: boolean; normalized?: any; issues: string[] } {
  const issues: string[] = [];
  if (!raw || typeof raw !== 'object') return { ok: false, issues: ['Question object is missing.'] };

  const typeRaw = String(raw.type || '').trim().toLowerCase();
  const type = typeRaw === 'vocabulary' ? 'vocab' : typeRaw;
  if (!['vocab', 'grammar', 'blank', 'reading', 'listening'].includes(type)) {
    issues.push(`Unsupported question type "${typeRaw}".`);
  }

  const rawOptions = Array.isArray(raw.options) ? raw.options : [];
  if (rawOptions.length !== 4) {
    issues.push(`Expected 4 options, found ${rawOptions.length}.`);
  }

  const options = rawOptions.slice(0, 4).map((opt: any, index: number) => ({
    id: index + 1,
    text: normalizeChoiceText(typeof opt === 'object' ? opt?.text : opt),
  }));

  if (options.some((o) => !o.text)) issues.push('All 4 options must contain text.');
  if (options.some((o) => o.text.length > 90)) issues.push('An option exceeds 90 characters.');
  if (new Set(options.map((o) => o.text.toLowerCase())).size !== options.length) {
    issues.push('Options contain duplicates.');
  }

  let questionText = cleanLine(raw.question_text ?? raw.question, 500);
  if (type === 'blank') {
    if (questionText.includes('____') && !questionText.includes('--------')) {
      questionText = questionText.replace(/_{4,}/g, '--------');
    }
    const hasBlank = questionText.includes('--------') || String(raw.passage || '').includes('--------') || String(raw.passage || '').includes('____');
    if (!hasBlank) issues.push('Blank question must include "--------".');
  }
  if (!questionText) issues.push('question_text is required.');
  if (questionText.length > 220) issues.push(`question_text too long (${questionText.length}/220).`);

  const passage = typeof raw.passage === 'string' ? raw.passage.replace(/\r\n?/g, '\n').trim() : undefined;
  if (type === 'reading' && !passage) issues.push('Reading question requires passage.');
  if (passage && passage.length > 700) issues.push(`passage too long (${passage.length}/700).`);

  const transcript = cleanLine(raw.transcript_kr, 1000) || undefined;
  if (type === 'listening' && !transcript) issues.push('Listening question requires transcript_kr.');

  let correctOption = Number(raw.correct_option ?? raw.correctOption);
  const rawAnswer = normalizeChoiceText(raw.correct_answer ?? raw.correctAnswer);
  if (!Number.isInteger(correctOption) || correctOption < 1 || correctOption > 4) {
    const matched = options.find((o) => o.text.toLowerCase() === rawAnswer.toLowerCase());
    correctOption = matched ? matched.id : 0;
  }
  if (!correctOption || !options[correctOption - 1]) {
    issues.push('Could not map correct_answer/correct_option to one of the 4 choices.');
  } else if (rawAnswer && options[correctOption - 1].text.toLowerCase() !== rawAnswer.toLowerCase()) {
    issues.push('correct_answer text does not match correct_option.');
  }

  if (recentFingerprints?.length && questionText) {
    const fingerprint = questionText.toLowerCase().replace(/\s+/g, ' ').slice(0, 60);
    if (recentFingerprints.some((fp) => fp && fingerprint && fp.toLowerCase() === fingerprint)) {
      issues.push('Duplicate question closely matching recent chapter history.');
    }
  }

  if (issues.length > 0) return { ok: false, issues };

  const correctAnswer = options[correctOption - 1].text;
  const rawExpl = cleanLine(raw.explanation_mm ?? raw.explanation, 200);
  const explanation_mm = rawExpl || `အဖြေမှန်: ${correctOption}. ${correctAnswer}`;

  return {
    ok: true,
    issues: [],
    normalized: {
      type,
      title: cleanLine(raw.title || `${type} practice`, 160),
      ...(passage ? { passage } : {}),
      question_text: questionText,
      options,
      correct_option: correctOption,
      correct_answer: correctAnswer,
      explanation_mm,
      ...(transcript ? { transcript_kr: transcript } : {}),
      ...(raw.speaker_mode === 'double' || raw.speaker_mode === 'single' ? { speaker_mode: raw.speaker_mode } : {}),
      ...(Array.isArray(raw.vocabulary)
        ? {
            vocabulary: raw.vocabulary
              .slice(0, 8)
              .map((v: any) => ({ word: cleanLine(v?.word, 80), meaning: cleanLine(v?.meaning, 160) }))
              .filter((v: any) => v.word),
          }
        : {}),
    },
  };
}

export function buildAutoRepairPrompt(rawJson: string, issues: string[]): string {
  return `${STATIC_EXAM_SYSTEM_PREFIX}

REPAIR TASK: Fix the following JSON issues without changing the educational topic:
ISSUES:
${issues.map((issue, idx) => `${idx + 1}. ${issue}`).join('\n')}

BROKEN JSON:
${rawJson.slice(0, 4000)}

Return strictly the repaired valid JSON only.`;
}
