
export type FlashcardType = 'vocab' | 'grammar' | 'blank' | 'reading' | 'listening' | 'motivation' | 'explanation' | 'multi_meaning' | 'line' | 'traditional' | 'explain_line' | 'simple_line' | 'quiz_word' | 'grammar_comparison' | 'image_enhance';

// Shared interface for logo support
interface WithLogo {
  logo?: string;
  logo_settings?: { opacity: number; scale: number; radius?: number; };
}

export interface VocabData extends WithLogo {
  type: 'vocab';
  korean_word: string;
  pronunciation: string;
  meaning_mm: string;
  example_kr: string;
  example_mm: string;
  tip?: string;
}

export interface GrammarExample {
  kr: string;
  mm: string;
}

export interface GrammarData extends WithLogo {
  type: 'grammar';
  pattern: string;
  meaning_mm: string;
  usage_mm: string;
  structure: string;
  examples: GrammarExample[];
  summary_table?: string;
}

export interface QuestionOption {
  id: number;
  text: string;
}

export interface QuestionData extends WithLogo {
  type: 'blank' | 'reading' | 'line' | 'simple_line';
  title: string; 
  passage?: string; 
  question_text: string;
  options?: QuestionOption[]; 
  correct_answer?: string;
  explanation_mm?: string;
  question_number?: string;
}

export type ListeningQuestionType = 'single_statement' | 'question_response' | 'dialogue';

export interface ListeningData extends WithLogo {
  type: 'listening';
  title: string;
  listening_type: ListeningQuestionType;
  speaker_mode: 'single' | 'double';
  transcript_kr: string;
  question_text: string;
  options: QuestionOption[];
  correct_answer: string;
  explanation_mm: string;
  vocabulary?: { word: string; meaning: string }[];
  audio_base64?: string;
  audio_mime_type?: 'audio/wav';
  tts_model?: string;
  tts_voice?: string;
}

export interface MeaningEntry {
  definition_mm: string;
  example_kr: string;
  example_mm: string;
}

export interface MultiMeaningData extends WithLogo {
  type: 'multi_meaning';
  title: string;
  word_list: {
      korean: string;
      myanmar: string;
  }[];
}

export interface MotivationData extends WithLogo {
  type: 'motivation';
  korean_quote: string;
  vocab_list: { word: string; meaning: string }[];
  author?: string;
  background_theme?: 'sky' | 'sunset' | 'night' | 'minimal' | 'forest' | 'ocean' | 'paper';
}

export interface ExplanationData extends WithLogo {
  type: 'explanation';
  question_image_text?: string; 
  question_title: string;
  correct_answer: string;
  why_correct_mm: string;
  why_wrong_mm: string;
  key_vocab: { word: string; meaning: string }[];
}

export interface TraditionalData extends WithLogo {
  type: 'traditional';
  title: string;
  title_meaning_mm: string;
  korean_passage: string;
  vocab_list: { word: string; meaning: string }[];
  image?: string;
  image_settings?: { x: number; y: number; scale: number };
}

export interface ExplainLineData extends WithLogo {
  type: 'explain_line';
  question_text: string;
  target_word: string;
  correct_synonym: string;
  meaning_comparison_mm: string;
  context_mm: string;
  other_options_analysis: { option: string; why_wrong_mm: string }[];
  question_number?: string;
}

export interface QuizWordData extends WithLogo {
  type: 'quiz_word';
  instruction: string;
  image?: string;
  image_error?: string;
  puzzle_chars: string[];
  options: { id: number; text: string }[];
}

export interface GrammarComparisonData extends WithLogo {
  type: 'grammar_comparison';
  grammar1: string;
  grammar2: string;
  title: string;
  comparison_table: {
    feature: string;
    g1: string;
    g2: string;
  }[];
  key_differences: string[];
  examples: {
    korean: string;
    myanmar: string;
    type: 'correct' | 'incorrect';
    note?: string;
  }[];
}

export interface ImageEnhanceData extends WithLogo {
    type: 'image_enhance';
    description: string;
    image: string;
}

export type FlashcardContent = VocabData | GrammarData | QuestionData | ListeningData | MultiMeaningData | MotivationData | ExplanationData | TraditionalData | ExplainLineData | QuizWordData | GrammarComparisonData | ImageEnhanceData;
