import {
  CONTENT_BANK_PUBLISHABLE_KEY,
  CONTENT_BANK_SUPABASE_URL,
  getContentAdminAccessToken,
} from './supabaseAdminAuthService';
import type { FlashcardContent } from '../types';

export type DatabaseGenerationSkill = 'vocab' | 'grammar' | 'blank' | 'reading' | 'listening';

export interface ChapterContextResult {
  ok: true;
  authorized: true;
  chapter: {
    chapter_number: number;
    book: number;
    title_ko: string;
    title_mm?: string | null;
    section_name?: string | null;
  };
  skill: DatabaseGenerationSkill;
  textbookPageCount: number;
  textbookCharacterCount: number;
  textbookSections: Record<string, number>;
  textbookPages: Array<{
    document_id: string;
    chapter_number: number;
    page_in_chapter: number;
    printed_page_number: number;
    section_type: string;
    content_text: string;
    text_char_count: number;
    hangul_char_count: number;
    extraction_method: string;
    source_asset_url: string;
    source_asset_sha256: string;
    metadata: Record<string, unknown>;
  }>;
  hasFullText: boolean;
  knowledgeCount: number;
  typeCounts: Record<string, number>;
  items: any[];
  generationContext: string;
  ready: boolean;
  warning?: string | null;
}

export interface DatabaseQuestionItem {
  id: string;
  contentId: string;
  chapterNumber: number;
  skill: string;
  questionFamily?: string | null;
  title?: string | null;
  questionText: string;
  verificationStatus?: string | null;
  status?: string | null;
  createdAt?: string | null;
  content: FlashcardContent;
}

export interface DatabaseQuestionResult {
  ok: true;
  authorized: true;
  chapter: ChapterContextResult['chapter'];
  skill: DatabaseGenerationSkill;
  questions: DatabaseQuestionItem[];
  count: number;
}

export const CHAPTER_CONTEXT_FUNCTION_URL = `${CONTENT_BANK_SUPABASE_URL}/functions/v1/chapter-context`;

export async function getChapterGenerationContext(
  chapter: number,
  skill: DatabaseGenerationSkill,
): Promise<ChapterContextResult> {
  const accessToken = await getContentAdminAccessToken();
  if (!accessToken) throw new Error('Admin login required before using Database Source.');

  const url = `${CHAPTER_CONTEXT_FUNCTION_URL}?chapter=${encodeURIComponent(chapter)}&skill=${encodeURIComponent(skill)}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      apikey: CONTENT_BANK_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `Chapter context failed (${response.status})`);
  return data as ChapterContextResult;
}

export async function getDatabaseQuestions(
  chapter: number,
  skill: DatabaseGenerationSkill,
): Promise<DatabaseQuestionResult> {
  const accessToken = await getContentAdminAccessToken();
  if (!accessToken) throw new Error('Admin login required before browsing Official Data.');

  const url = `${CHAPTER_CONTEXT_FUNCTION_URL}?view=questions&chapter=${encodeURIComponent(chapter)}&skill=${encodeURIComponent(skill)}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      apikey: CONTENT_BANK_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `Official Data browse failed (${response.status})`);
  return data as DatabaseQuestionResult;
}
