import { FlashcardContent } from '../types';
import {
  CONTENT_BANK_FUNCTION_URL,
  CONTENT_BANK_PUBLISHABLE_KEY,
  getContentAdminAccessToken,
} from './supabaseAdminAuthService';

export interface ContentBankStatus {
  configured: boolean;
  supabaseUrlConfigured: boolean;
  serviceRoleConfigured: boolean;
  mode: 'edge_function';
  authenticated: boolean;
  authorized: boolean;
  email?: string;
}

export interface SaveDraftResult {
  success: true;
  questionId: string;
  contentId: string;
  status: 'draft' | 'review' | 'verified';
  quality: ReviewQuality;
  audioStored?: boolean;
}

export type ReviewQuality = 'draft' | 'reviewed' | 'approved';

export async function getContentBankStatus(): Promise<ContentBankStatus> {
  const accessToken = await getContentAdminAccessToken();

  if (!accessToken) {
    return {
      configured: true,
      supabaseUrlConfigured: true,
      serviceRoleConfigured: true,
      mode: 'edge_function',
      authenticated: false,
      authorized: false,
    };
  }

  const response = await fetch(CONTENT_BANK_FUNCTION_URL, {
    method: 'GET',
    headers: {
      apikey: CONTENT_BANK_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (response.status === 401) {
    return {
      configured: true,
      supabaseUrlConfigured: true,
      serviceRoleConfigured: true,
      mode: 'edge_function',
      authenticated: false,
      authorized: false,
    };
  }

  if (response.status === 403) {
    return {
      configured: true,
      supabaseUrlConfigured: true,
      serviceRoleConfigured: true,
      mode: 'edge_function',
      authenticated: true,
      authorized: false,
      email: data?.email,
    };
  }

  if (!response.ok) {
    throw new Error(data?.error || `Content bank status failed (${response.status})`);
  }

  return {
    configured: true,
    supabaseUrlConfigured: true,
    serviceRoleConfigured: true,
    mode: 'edge_function',
    authenticated: true,
    authorized: true,
    email: data?.email,
  };
}

export async function saveGeneratedDraft(
  content: FlashcardContent,
  chapterNumber?: number | null,
  sourceInput?: string,
  quality: ReviewQuality = 'draft',
): Promise<SaveDraftResult> {
  const accessToken = await getContentAdminAccessToken();
  if (!accessToken) {
    throw new Error('Admin login required before saving a draft.');
  }

  const response = await fetch(CONTENT_BANK_FUNCTION_URL, {
    method: 'POST',
    headers: {
      apikey: CONTENT_BANK_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      content,
      chapterNumber: chapterNumber ?? null,
      sourceInput: sourceInput || null,
      quality,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Save draft failed (${response.status})`);
  }
  return data as SaveDraftResult;
}
