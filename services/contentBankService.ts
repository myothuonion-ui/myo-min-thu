import { FlashcardContent } from '../types';

export interface ContentBankStatus {
  configured: boolean;
  supabaseUrlConfigured: boolean;
  serviceRoleConfigured: boolean;
}

export interface SaveDraftResult {
  success: true;
  questionId: string;
  contentId: string;
  status: 'draft';
}

export async function getContentBankStatus(): Promise<ContentBankStatus> {
  const response = await fetch('/api/content/status');
  if (!response.ok) {
    throw new Error(`Content bank status failed (${response.status})`);
  }
  return response.json();
}

export async function saveGeneratedDraft(
  content: FlashcardContent,
  chapterNumber?: number | null,
  sourceInput?: string
): Promise<SaveDraftResult> {
  const response = await fetch('/api/content/save-draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content,
      chapterNumber: chapterNumber ?? null,
      sourceInput: sourceInput || null
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Save draft failed (${response.status})`);
  }
  return data as SaveDraftResult;
}
