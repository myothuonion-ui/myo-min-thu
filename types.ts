
export type FlashcardType = 'vocab' | 'grammar' | 'blank' | 'reading' | 'motivation' | 'explanation' | 'multi_meaning' | 'line' | 'traditional' | 'explain_line' | 'simple_line' | 'quiz_word' | 'grammar_comparison' | 'image_enhance';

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
  correct_answer?: string; // Optional here as it might be used in logic but not always shown
  explanation_mm?: string;
  question_number?: string; // Added field for manual question numbering
}

export interface MeaningEntry {
  definition_mm: string;
  example_kr: string;
  example_mm: string;
}

export interface MultiMeaningData extends WithLogo {
  type: 'multi_meaning';
  title: string; // Title of the vocab list (e.g. "Chapter 1", "Fruit", "Uploaded Image")
  word_list: {
      korean: string;
      myanmar: string;
  }[];
}

export interface MotivationData extends WithLogo {
  type: 'motivation';
  korean_quote: string;
  vocab_list: { word: string; meaning: string }[]; // Restored vocab list
  author?: string; // Optional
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
  title: string; // The topic name
  title_meaning_mm: string; // Meaning of the title in Myanmar
  korean_passage: string; // The full description in Korean
  vocab_list: { word: string; meaning: string }[]; // Key terms in Myanmar
  image?: string; // Optional user uploaded image (base64)
  image_settings?: { x: number; y: number; scale: number }; // New: Position and Scale settings
  // Logo fields inherited from WithLogo
}

export interface ExplainLineData extends WithLogo {
  type: 'explain_line';
  question_text: string; // The full sentence with (underlined part)
  target_word: string; // The word inside ()
  correct_synonym: string; // The answer
  meaning_comparison_mm: string; // Explanation of why they are similar
  context_mm: string; // Context of the sentence
  other_options_analysis: { option: string; why_wrong_mm: string }[];
  question_number?: string; // Added field for manual question numbering
}

export interface QuizWordData extends WithLogo {
  type: 'quiz_word';
  instruction: string; // e.g., "3. 빈칸에 들어갈 가장 알맞은 것을 고르십시오."
  image?: string; // Base64 generated image
  image_error?: string;
  puzzle_chars: string[]; // e.g. ["", "거", "지"] where "" is blank
  options: { id: number; text: string }[];
}

export interface GrammarComparisonData extends WithLogo {
  type: 'grammar_comparison';
  grammar1: string; // Name of G1
  grammar2: string; // Name of G2
  title: string; // "G1 vs G2"
  // REMOVED core_meaning
  comparison_table: {
    feature: string; // e.g. "Tense", "Reason"
    g1: string;
    g2: string;
  }[];
  key_differences: string[]; // Bullet points
  examples: {
    korean: string;
    myanmar: string;
    type: 'correct' | 'incorrect';
    note?: string; // e.g. "G1 Usage"
  }[];
}

export interface ImageEnhanceData extends WithLogo {
    type: 'image_enhance';
    description: string; // What the AI saw
    image: string; // The new high-res image
}

export type FlashcardContent = VocabData | GrammarData | QuestionData | MultiMeaningData | MotivationData | ExplanationData | TraditionalData | ExplainLineData | QuizWordData | GrammarComparisonData | ImageEnhanceData;
