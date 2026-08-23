import type { FlashcardContent, FlashcardType, QuestionOption } from '../types';

export type ContentValidationResult = {
  errors: string[];
  warnings: string[];
  optionAnswerMatches: number;
};

const requiredTextByType: Partial<Record<FlashcardType, string[]>> = {
  vocab: ['korean_word', 'meaning_mm', 'example_kr', 'example_mm'],
  grammar: ['pattern', 'meaning_mm', 'usage_mm', 'structure'],
  blank: ['title', 'question_text', 'correct_answer'],
  reading: ['title', 'passage', 'question_text', 'correct_answer'],
  listening: ['title', 'transcript_kr', 'question_text', 'correct_answer'],
  motivation: ['korean_quote'],
  explanation: ['question_title', 'correct_answer', 'why_correct_mm'],
  multi_meaning: ['title'],
  line: ['title', 'correct_answer'],
  traditional: ['title', 'korean_passage'],
  explain_line: ['question_text', 'target_word', 'correct_synonym'],
  simple_line: ['title', 'correct_answer'],
  grammar_comparison: ['grammar1', 'grammar2', 'title'],
  image_enhance: ['description', 'image'],
};

const optionTypes = new Set<FlashcardType>(['blank', 'reading', 'listening', 'line', 'simple_line']);

function normalized(value: unknown) {
  return String(value ?? '').replace(/^[①②③④1-4][.)\s-]*/, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
}

function textAt(content: FlashcardContent, key: string) {
  return String((content as unknown as Record<string, unknown>)[key] ?? '').trim();
}

function optionsOf(content: FlashcardContent): QuestionOption[] {
  const raw = (content as unknown as { options?: unknown }).options;
  if (!Array.isArray(raw)) return [];
  return raw.map((option, index) => {
    if (option && typeof option === 'object') {
      const item = option as { id?: unknown; text?: unknown };
      return { id: Number(item.id) || index + 1, text: String(item.text ?? '') };
    }
    return { id: index + 1, text: String(option ?? '') };
  });
}

export function validateFlashcardContent(content: FlashcardContent): ContentValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const required = requiredTextByType[content.type] || [];
  for (const key of required) {
    if (!textAt(content, key)) errors.push(`${key.replace(/_/g, ' ')} is required.`);
  }

  let optionAnswerMatches = 0;
  if (optionTypes.has(content.type)) {
    const options = optionsOf(content);
    if (options.length !== 4) errors.push('Exactly four answer choices are required.');
    if (options.some((option) => !option.text.trim())) errors.push('Every answer choice must contain text.');
    const unique = new Set(options.map((option) => normalized(option.text)).filter(Boolean));
    if (unique.size !== options.length) errors.push('Answer choices must not be duplicated.');
    const answer = normalized((content as unknown as { correct_answer?: unknown }).correct_answer);
    optionAnswerMatches = options.filter((option) => normalized(option.text) === answer).length;
    if (answer && optionAnswerMatches !== 1) errors.push('Correct answer must match exactly one answer choice.');
  }

  if (content.type === 'blank' && !content.question_text.includes('--------')) {
    errors.push('Blank question must contain --------.');
  }

  if (content.type === 'listening') {
    if (content.speaker_mode === 'double') {
      const turns = content.transcript_kr.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      if (turns.length < 2 || turns.some((line) => !/^(Man|Woman):\s*\S/.test(line))) {
        errors.push('Two-speaker transcript must label every turn as Man: or Woman:.');
      }
    } else if (/^(Man|Woman):/m.test(content.transcript_kr)) {
      errors.push('Single-speaker transcript must not contain speaker labels.');
    }
    if (content.transcript_kr.length > 500) warnings.push('Listening transcript is longer than the 500-character safe target.');
  }

  const lengthRules: Array<[string, number]> = [
    ['title', 60], ['pattern', 60], ['question_text', 180], ['passage', 600],
    ['explanation_mm', 700], ['why_correct_mm', 700], ['why_wrong_mm', 700],
  ];
  for (const [key, limit] of lengthRules) {
    const value = textAt(content, key);
    if (value.length > limit) warnings.push(`${key.replace(/_/g, ' ')} is ${value.length}/${limit} characters.`);
  }
  for (const option of optionsOf(content)) {
    if (option.text.length > 90) warnings.push(`Choice ${option.id} is ${option.text.length}/90 characters.`);
  }

  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], optionAnswerMatches };
}

export function assertValidGeneratedContent(content: FlashcardContent) {
  const result = validateFlashcardContent(content);
  if (result.errors.length > 0) {
    throw new Error(`Generated draft failed the quality gate: ${result.errors.join(' ')}`);
  }
  return content;
}
