// Unified EPS-TOPIK Exam Brain & 3-Tier Context Harness.
// Runtime-agnostic TypeScript module shared by Vite frontend and Supabase Deno functions.

export type BrainLevel = 'normal' | 'medium' | 'hard' | 'extra_hard';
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

export const BRAIN_LEVELS: readonly BrainLevel[] = ['normal', 'medium', 'hard', 'extra_hard'] as const;

export function normalizeBrainLevel(value: unknown): BrainLevel {
  const normalized = String(value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized === 'normal' || normalized === 'easy') return 'normal';
  if (normalized === 'extra_hard' || normalized === 'extrahard') return 'extra_hard';
  if (normalized === 'hard') return 'hard';
  return 'medium';
}

export function normalizedTemperatureFor(level: BrainLevel, isQa = false): number {
  if (isQa) return 0.1;
  if (level === 'normal') return 0.25;
  if (level === 'hard') return 0.35;
  if (level === 'extra_hard') return 0.38;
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
    'DIFFICULTY = NORMAL (Authentic EPS-TOPIK UBT Standard — TOPIK 2):',
    '- Build a realistic 2-sentence EPS-TOPIK workplace/daily context (NOT trivial textbook fragment).',
    '- Target high-frequency vocabulary, particles, or mid-sentence collocations; keep distractors plausible.',
  ].join('\n'),
  medium: [
    'DIFFICULTY = MEDIUM (Upper EPS-TOPIK UBT / TOPIK Level 3):',
    '- Use a 2-3 sentence passage OR 2-turn dialogue (가: ... / 나: ...) with practical reasoning.',
    '- MANDATORY MID-SENTENCE CLOZE: Place -------- inside the sentence (connective endings like -는 바람에, -느라고, -도록, -기 위해, -는 대신에, or a context-deduced collocation/noun phrase).',
    '- STRICTLY FORBID lazy sentence-final blanks (NEVER end the sentence with "... --------." or "... --------습니다.").',
    '- Use 4 same-form plausible options where grammar/vocabulary nuance decides the single right answer.',
  ].join('\n'),
  hard: [
    'DIFFICULTY = HARD (TOPIK Level 3-4 / UBT Reasoning Tier):',
    '- Craft a 3-4 sentence nuanced workplace/social passage featuring contrast, condition, or exception (하지만, 다만, 반면에, 불구하고, -는 데 반해, -을 뿐만 아니라).',
    '- For blank/grammar: MANDATORY mid-passage logical cloze after/before a contrast or causal pivot. STRICTLY FORBID sentence-final "... --------습니다." blanks.',
    '- For reading: test implicit inference, exception/condition traps, or "다음 글의 내용과 다른 것은 무엇입니까?" where all 4 choices share the same register & length and only exact passage logic distinguishes the answer.',
    '- All 4 choices MUST be grammatically valid Korean.',
  ].join('\n'),
  extra_hard: [
    'DIFFICULTY = EXTRA HARD (TOPIK Level 4-5 / Advanced Trap & Nuance Tier):',
    '- Craft a 3-4 sentence dense workplace policy, safety notice, or multi-turn reasoning dialogue using upper-intermediate grammar (-는 데 반해, -을 뿐만 아니라, -기 마련이다, -는 한, -다 보니, 다만, 반면, 불구하고).',
    '- For blank/grammar: MANDATORY mid-clause logical pivot slot where 2+ choices feel tempting grammatically and only global discourse logic reveals the single answer. STRICTLY FORBID sentence-final "... --------습니다." blanks.',
    '- For reading/listening: test hidden exceptions, conditional reversals, or "다음 글의 내용과 다른 것은 무엇입니까?" using paraphrased choices of matching length and register.',
    '- Keep all 4 choices natural Korean and place the correct answer variably across options 1-4.',
  ].join('\n'),
};

export const EXAM_PATTERN_BLUEPRINTS: readonly string[] = [
  'Mid-Clause Connective Cloze (-는 바람에 / -느라고 / -는 대신에 / -기 위해)',
  'Two-Turn Workplace Dialogue Logic (가/나 exchange testing implicit intent)',
  'Rule + Exception Contrast Twist (하지만 / 다만 / 반면에 separating rule from exception)',
  'Near-Synonym Workplace Collocation (4 same-POS verbs/nouns distinguished strictly by context)',
  'Cause-and-Effect Workplace Procedure (sequence + conditional precaution)',
  'Indirect Inference Reading / Polarity Trap (다른 것 / 알맞지 않은 것 with paraphrased options)',
];

export function pickExamPatternBlueprint(skill: ExamSkill, level: BrainLevel, seed = 0): string {
  const levelOffset = level === 'extra_hard' ? 3 : level === 'hard' ? 2 : level === 'medium' ? 1 : 0;
  const index = Math.abs(seed + skill.length * 7 + levelOffset) % EXAM_PATTERN_BLUEPRINTS.length;
  return EXAM_PATTERN_BLUEPRINTS[index];
}

export const GOLDEN_EXAMPLES: Record<ExamSkill, string> = {
  vocab: '{"type":"vocab","title":"다음 단어와 비슷한 말은 무엇입니까?","question_text":"소화기 안전핀을 먼저 <u>제거한</u> 후에 손잡이를 힘껏 누르십시오.","options":[{"id":1,"text":"꽂은"},{"id":2,"text":"뺀"},{"id":3,"text":"숨긴"},{"id":4,"text":"잠근"}],"correct_option":2,"correct_answer":"뺀","explanation_mm":"제거하다 (ဖယ်ရှားသည်) သည် 빼다 (ဆွဲထုတ်သည်) နှင့် အဓိပ္ပာယ်တူသည်။"}',
  grammar: '{"type":"grammar","title":"빈칸에 들어갈 가장 알맞은 것을 고르십시오.","question_text":"어젯밤에 갑자기 비가 -------- 오늘 현장 공사는 잠시 연기하기로 했습니다.","options":[{"id":1,"text":"오는 대신에"},{"id":2,"text":"오기 때문에"},{"id":3,"text":"오는 바람에"},{"id":4,"text":"오지 않도록"}],"correct_option":3,"correct_answer":"오는 바람에","explanation_mm":"မမျှော်လင့်ဘဲ မိုးရွာသည့်အတွက်ကြောင့် (-는 바람에) အလုပ်ရွှေ့ဆိုင်းရသည်။"}',
  blank: '{"type":"blank","title":"빈칸에 들어갈 가장 알맞은 것을 고르십시오.","question_text":"작업 중 기계에 이상이 생기면 직접 수리하지 말고 -------- 즉시 전원을 차단한 뒤 반장님께 보고해야 합니다.","options":[{"id":1,"text":"방금"},{"id":2,"text":"아마"},{"id":3,"text":"거의"},{"id":4,"text":"반드시"}],"correct_option":4,"correct_answer":"반드시","explanation_mm":"မတော်တဆမှုကာကွယ်ရန် ချက်ချင်းမီးပိတ်ပြီး မဖြစ်မနေ (반드시) သတင်းပို့ရမည်။"}',
  reading: '{"type":"reading","title":"다음 글을 읽고 내용과 다른 것을 고르십시오.","passage":"우리 공장에서는 야간 근무를 하는 직원들에게만 저녁 식사를 무료로 제공합니다. 다만 주간 근무자라도 사전에 연장 근무를 신청한 경우에는 식권을 받을 수 있습니다.","question_text":"이 글의 내용과 다른 것은 무엇입니까?","options":[{"id":1,"text":"야간 근무 직원은 무료로 저녁을 먹을 수 있다."},{"id":2,"text":"모든 주간 근무자는 조건 없이 무료 식사를 받는다."},{"id":3,"text":"주간 근무자도 연장 근무를 신청하면 식권을 받는다."},{"id":4,"text":"연장 근무 식권을 받으려면 미리 신청해야 한다."}],"correct_option":2,"correct_answer":"모든 주간 근무자는 조건 없이 무료 식사를 받는다.","explanation_mm":"နေ့ဆိုင်းသမားများသည် အချိန်ပိုကြိုတင်လျှောက်မှသာ ထမင်းလက်မှတ်ရသည်။"}',
  listening: '{"type":"listening","title":"다음을 듣고 내용과 관계있는 것을 고르십시오.","question_text":"남자는 왜 여자의 제안을 거절했습니까?","transcript_kr":"Woman: 반장님, 이 자재를 오늘 오후에 바로 옮길까요?\\nMan: 아직 바닥 페인트가 마르지 않았으니까 내일 아침에 옮기는 게 좋겠어요.","speaker_mode":"double","options":[{"id":1,"text":"오후에 자재가 도착하지 않았기 때문이다."},{"id":2,"text":"내일 아침에 공장이 쉬기 때문이다."},{"id":3,"text":"바닥 페인트가 아직 마르지 않았기 때문이다."},{"id":4,"text":"다른 작업장에 먼저 가야 하기 때문이다."}],"correct_option":3,"correct_answer":"바닥 페인트가 아직 마르지 않았기 때문이다.","explanation_mm":"ကြမ်းခင်းဆေးမခြောက်သေးသောကြောင့် မနက်ဖြန်မှ ရွှေ့ရန် ပြောခြင်းဖြစ်သည်။"}',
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
  const blueprint = pickExamPatternBlueprint(sampleSkill, level, params.chapter);
  return `${STATIC_EXAM_SYSTEM_PREFIX}

${BRAIN_LEVEL_RUBRIC[level]}

PATTERN FOCUS: ${blueprint}

TASK FOR CHAPTER ${params.chapter}:
${params.planInstruction}

FORMAT RULES:
- Return JSON object ONLY: {"questions":[...]}.
- type must be one of vocab, grammar, blank, reading, listening.
- Exactly 4 distinct Korean choices in options: [{"id":1,"text":"..."},...,{"id":4,"text":"..."}].
- correct_option is integer 1..4 and correct_answer equals that choice text.
- For blank, question_text or passage MUST contain "--------" INSIDE the sentence (never at "... --------습니다.").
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
  const blueprint = pickExamPatternBlueprint(params.skill, level, params.contextText.length);
  return `${STATIC_EXAM_SYSTEM_PREFIX}

${BRAIN_LEVEL_RUBRIC[level]}

PATTERN FOCUS: ${blueprint}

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

export function shuffleQuestionOptions<T extends Record<string, any>>(item: T, randomFn: () => number = Math.random): T {
  if (!item || typeof item !== 'object' || !Array.isArray(item.options) || item.options.length !== 4) {
    return item;
  }
  const normalizedOptions = item.options.map((opt: any, index: number) => ({
    id: index + 1,
    text: normalizeChoiceText(typeof opt === 'object' ? opt?.text : opt),
  }));
  const rawOptionNum = Number(item.correct_option ?? item.correctOption);
  const rawAnswerText = normalizeChoiceText(item.correct_answer ?? item.correctAnswer);
  let correctIndex = Number.isInteger(rawOptionNum) && rawOptionNum >= 1 && rawOptionNum <= 4 ? rawOptionNum - 1 : -1;
  if (correctIndex < 0 && rawAnswerText) {
    correctIndex = normalizedOptions.findIndex((o) => o.text.toLowerCase() === rawAnswerText.toLowerCase());
  }
  if (correctIndex < 0 || !normalizedOptions[correctIndex]?.text) {
    return item;
  }

  const tagged = normalizedOptions.map((opt, idx) => ({ text: opt.text, isCorrect: idx === correctIndex }));
  for (let i = tagged.length - 1; i > 0; i -= 1) {
    const j = Math.max(0, Math.min(i, Math.floor(randomFn() * (i + 1))));
    const tmp = tagged[i];
    tagged[i] = tagged[j];
    tagged[j] = tmp;
  }

  const nextCorrectIndex = tagged.findIndex((entry) => entry.isCorrect);
  const shuffledOptions = tagged.map((entry, idx) => ({ id: idx + 1, text: entry.text }));
  const nextCorrectOption = nextCorrectIndex + 1;
  const nextCorrectAnswer = shuffledOptions[nextCorrectIndex].text;

  return {
    ...item,
    options: shuffledOptions,
    correct_option: nextCorrectOption,
    correct_answer: nextCorrectAnswer,
  };
}

export function validateExamQuestionCode(
  raw: any,
  recentFingerprints?: string[],
  level?: unknown,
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

  const resolvedLevel = level ? normalizeBrainLevel(level) : undefined;
  let questionText = cleanLine(raw.question_text ?? raw.question, 500);
  if (type === 'blank') {
    if (questionText.includes('____') && !questionText.includes('--------')) {
      questionText = questionText.replace(/_{4,}/g, '--------');
    }
    const hasBlank = questionText.includes('--------') || String(raw.passage || '').includes('--------') || String(raw.passage || '').includes('____');
    if (!hasBlank) issues.push('Blank question must include "--------".');
  }
  if ((type === 'blank' || type === 'grammar') && (resolvedLevel === 'medium' || resolvedLevel === 'hard' || resolvedLevel === 'extra_hard')) {
    const lazySentenceFinalBlank = /--------\s*(?:습니다|ㅂ니다|합니다|입니다|어요|아요|해요|다)?\s*[.?!]?\s*$/;
    if (lazySentenceFinalBlank.test(questionText)) {
      issues.push('Blank must be placed mid-sentence (clause connector, collocation, or contextual phrase), not at the sentence-final ending.');
    }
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

  const shuffled = shuffleQuestionOptions({
    options,
    correct_option: correctOption,
    correct_answer: options[correctOption - 1].text,
  });
  const finalOptions = shuffled.options;
  const finalCorrectOption = shuffled.correct_option;
  const finalCorrectAnswer = shuffled.correct_answer;
  const rawExpl = cleanLine(raw.explanation_mm ?? raw.explanation, 200);
  const explanation_mm = rawExpl || `အဖြေမှန်: ${finalCorrectOption}. ${finalCorrectAnswer}`;

  return {
    ok: true,
    issues: [],
    normalized: {
      type,
      title: cleanLine(raw.title || `${type} practice`, 160),
      ...(passage ? { passage } : {}),
      question_text: questionText,
      options: finalOptions,
      correct_option: finalCorrectOption,
      correct_answer: finalCorrectAnswer,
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
