import { test } from 'node:test';
import assert from 'node:assert/strict';

const {
  BRAIN_LEVEL_RUBRIC,
  buildDeterministicDigest,
  buildUnifiedBatchPrompt,
  normalizeBrainLevel,
  normalizedTemperatureFor,
  shuffleQuestionOptions,
  sliceDigestForSkill,
  validateExamQuestionCode,
} = await import('../supabase/functions/_shared/exam-brain.ts');
const fs = await import('node:fs');
const path = await import('node:path');
const { renderQuestionCardSvg } = await import('../supabase/functions/_shared/telegram-card.ts');

test('context harness compresses a 55k textbook chapter into a compact <= 2200-char skill slice with rolling anti-duplicate memory', () => {
  const hugePages = Array.from({ length: 20 }, (_, i) => ({
    section_type: i % 2 === 0 ? 'vocabulary' : 'reading',
    content_text: `작업장 안전 수칙 문장 ${i + 1}입니다. 안전모를 반드시 착용해야 합니다. `.repeat(60),
  }));
  const hugeItems = Array.from({ length: 40 }, (_, i) => ({
    knowledge_type: i % 2 === 0 ? 'vocabulary' : 'grammar',
    label_ko: `어휘${i + 1}`,
    content_ko: `작업장 표현 ${i + 1} 예문입니다.`,
  }));

  const digest = buildDeterministicDigest(24, '작업장 안전', hugePages, hugeItems);
  const sliced = sliceDigestForSkill(digest, 'blank', ['귀마개', '안전모', '안전벨트']);

  assert.ok(sliced.length <= 2200, `Expected <= 2200 chars, got ${sliced.length}`);
  assert.ok(sliced.includes('VOCAB:'));
  assert.ok(sliced.includes('GRAMMAR:'));
  assert.ok(sliced.includes('AVOID REPEATING'));
  assert.ok(sliced.includes('귀마개'));
});

test('zero-token validator enforces UBT format, normalizes blanks, and detects duplicates/errors', () => {
  const validBlank = validateExamQuestionCode({
    type: 'blank',
    title: '빈칸에 들어갈 가장 알맞은 것을 고르십시오.',
    question_text: '작업장에서는 안전모를 ____ 써야 합니다.',
    options: [
      { id: 1, text: '반드시' },
      { id: 2, text: '천천히' },
      { id: 3, text: '조금만' },
      { id: 4, text: '나중에' },
    ],
    correct_option: 1,
    correct_answer: '반드시',
  });

  assert.equal(validBlank.ok, true);
  assert.ok(validBlank.normalized.question_text.includes('--------'));
  assert.ok(validBlank.normalized.explanation_mm.length > 0);

  const dupOpts = validateExamQuestionCode({
    type: 'reading',
    passage: '짧은 글입니다.',
    question_text: '맞는 것은?',
    options: [
      { id: 1, text: '하나' },
      { id: 2, text: '하나' },
      { id: 3, text: '셋' },
      { id: 4, text: '넷' },
    ],
    correct_option: 1,
  });
  assert.equal(dupOpts.ok, false);
  assert.ok(dupOpts.issues.some((i) => /duplicates/i.test(i)));

  const dupHistory = validateExamQuestionCode(validBlank.normalized, [validBlank.normalized.question_text]);
  assert.equal(dupHistory.ok, false);
  assert.ok(dupHistory.issues.some((i) => /Duplicate question/i.test(i)));

  // TOPIK 3-4 guard: reject lazy sentence-final "...습니다" blanks on Medium & Hard
  const lazyFinal = validateExamQuestionCode({
    type: 'blank',
    title: '빈칸에 들어갈 가장 알맞은 것을 고르십시오.',
    question_text: '작업이 끝나면 반드시 전원을 --------습니다.',
    options: [
      { id: 1, text: '꺼야 하' },
      { id: 2, text: '켜야 하' },
      { id: 3, text: '바꿔야 하' },
      { id: 4, text: '고쳐야 하' },
    ],
    correct_option: 1,
    correct_answer: '꺼야 하',
  }, undefined, 'hard');
  assert.equal(lazyFinal.ok, false);
  assert.ok(lazyFinal.issues.some((i) => /mid-sentence/i.test(i)));

  const midSentenceHard = validateExamQuestionCode({
    type: 'blank',
    title: '빈칸에 들어갈 가장 알맞은 것을 고르십시오.',
    question_text: '어젯밤 갑자기 비가 -------- 오늘 현장 공사는 내일로 연기하기로 했습니다.',
    options: [
      { id: 1, text: '오는 바람에' },
      { id: 2, text: '오는 대신에' },
      { id: 3, text: '오지 않도록' },
      { id: 4, text: '오더라도' },
    ],
    correct_option: 1,
    correct_answer: '오는 바람에',
  }, undefined, 'hard');
  assert.equal(midSentenceHard.ok, true);
});

test('provider-agnostic rubric, temperatures, and unified prompt support normal/medium/hard', () => {
  assert.equal(normalizeBrainLevel('easy'), 'normal');
  assert.equal(normalizeBrainLevel('HARD'), 'hard');
  assert.equal(normalizeBrainLevel('mixed'), 'medium');
  assert.equal(normalizedTemperatureFor('normal', false), 0.25);
  assert.equal(normalizedTemperatureFor('hard', false), 0.35);
  assert.equal(normalizedTemperatureFor('hard', true), 0.1);
  assert.ok(BRAIN_LEVEL_RUBRIC.hard.includes('DIFFICULTY = HARD'));

  const prompt = buildUnifiedBatchPrompt({
    chapter: 24,
    difficulty: 'hard',
    planInstruction: 'Fixed mode: reading=1',
    slicedContext: 'CHAPTER 24: 작업장 안전',
    primarySkill: 'reading',
  });
  assert.ok(prompt.includes('DIFFICULTY = HARD'));
  assert.ok(prompt.includes('TOPIK Level 3-4'));
  assert.ok(prompt.includes('PATTERN FOCUS:'));
  assert.ok(prompt.includes('GOLDEN EXAMPLE (reading)'));
});

test('renderQuestionCardSvg renders Original Library green 3D card with FB/TG footer and zero Myanmar explanations', () => {
  const svg = renderQuestionCardSvg(24, {
    type: 'reading',
    title: '다음 글을 읽고 내용과 같은 것을 고르십시오.',
    passage: '작업장에서는 안전모를 꼭 써야 합니다.',
    question_text: '맞는 것은 무엇입니까?',
    options: [
      { id: 1, text: '안전모를 써야 합니다.' },
      { id: 2, text: '안전모를 벗어야 합니다.' },
      { id: 3, text: '기계를 켜 두어야 합니다.' },
      { id: 4, text: '창문을 열어야 합니다.' },
    ],
  }, 1);

  assert.match(svg, /fill="#cceac1"/);
  assert.match(svg, /EPS Topik Myanmar/);
  assert.match(svg, /EPS မေးခွန်းဟောင်းများ/);
  assert.match(svg, /@epstopikmyanmarubtexam/);
  assert.doesNotMatch(svg, /explanation|ရှင်းလင်းချက်/i);
});

test('shuffleQuestionOptions distributes answers across 1-4 while keeping answer text synchronized', () => {
  const sample = {
    type: 'blank',
    options: [
      { id: 1, text: '정답' },
      { id: 2, text: '오답A' },
      { id: 3, text: '오답B' },
      { id: 4, text: '오답C' },
    ],
    correct_option: 1,
    correct_answer: '정답',
  };
  const seenPositions = new Set();
  for (let trial = 0; trial < 40; trial += 1) {
    let step = 0;
    const seedVals = [((trial * 37) % 100) / 100, ((trial * 61 + 17) % 100) / 100, ((trial * 83 + 53) % 100) / 100];
    const shuffled = shuffleQuestionOptions(sample, () => seedVals[step++ % seedVals.length]);
    assert.equal(shuffled.options.length, 4);
    assert.deepEqual(shuffled.options.map((o) => o.id), [1, 2, 3, 4]);
    assert.equal(shuffled.options[shuffled.correct_option - 1].text, '정답');
    assert.equal(shuffled.correct_answer, '정답');
    seenPositions.add(shuffled.correct_option);
  }
  assert.ok(seenPositions.size >= 3, `Expected varied positions across 1-4, got ${[...seenPositions]}`);
});

test('extra_hard brain tier, rubric, and clean Main Template publishing without spoiler answers', () => {
  assert.equal(normalizeBrainLevel('extra_hard'), 'extra_hard');
  assert.equal(normalizeBrainLevel('Extra Hard'), 'extra_hard');
  assert.equal(normalizedTemperatureFor('extra_hard', false), 0.38);
  assert.ok(BRAIN_LEVEL_RUBRIC.extra_hard.includes('DIFFICULTY = EXTRA HARD'));
  assert.ok(BRAIN_LEVEL_RUBRIC.extra_hard.includes('TOPIK Level 4-5'));

  const lazyExtraHard = validateExamQuestionCode({
    type: 'grammar',
    question_text: '주말에는 집에서 쉬--------습니다.',
    options: [
      { id: 1, text: '겠' },
      { id: 2, text: '었' },
      { id: 3, text: '고 싶' },
      { id: 4, text: '어 야 하' },
    ],
    correct_option: 1,
    correct_answer: '겠',
  }, undefined, 'extra_hard');
  assert.equal(lazyExtraHard.ok, false);
  assert.ok(lazyExtraHard.issues.some((i) => /mid-sentence/i.test(i)));

  const telegramAutomationSrc = fs.readFileSync(path.resolve('supabase/functions/_shared/telegram-automation.ts'), 'utf8');
  const templateSection = telegramAutomationSrc.slice(
    telegramAutomationSrc.indexOf("if (outputMode === 'template') {"),
    telegramAutomationSrc.indexOf("if (item.type === 'listening') {"),
  );
  assert.ok(!templateSection.includes('tg-spoiler'), 'Main Template Telegram photo send must not include spoiler answers');
  assert.ok(!templateSection.includes('အဖြေမှန်:'), 'Main Template Telegram photo send must not include answer text');
});
