export const CONTENT_BANK_SUPABASE_URL = 'https://kxsqnwxvxodidwumdlkd.supabase.co';
export const CONTENT_BANK_PUBLISHABLE_KEY = 'sb_publishable_eHAdSuFW7gg6j1efIFHpeA_qC-5Wlb5';
export const CONTENT_BANK_FUNCTION_URL = `${CONTENT_BANK_SUPABASE_URL}/functions/v1/save-draft`;

const SESSION_STORAGE_KEY = 'eps_content_bank_admin_session';

type StoredSession = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user?: {
    email?: string;
  };
};

export interface AdminAuthResult {
  email: string;
  needsEmailConfirmation: boolean;
}

function normalizeSession(payload: any): StoredSession | null {
  const source = payload?.session || payload;
  if (!source?.access_token || !source?.refresh_token) return null;

  const expiresIn = Number(source.expires_in || 3600);
  return {
    access_token: source.access_token,
    refresh_token: source.refresh_token,
    expires_at: Date.now() + Math.max(60, expiresIn - 60) * 1000,
    user: payload?.user || source?.user || undefined,
  };
}

function saveSession(session: StoredSession | null) {
  if (!session) {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    return;
  }
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

function readSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    return null;
  }
}

async function authRequest(path: string, body: Record<string, unknown>) {
  const response = await fetch(`${CONTENT_BANK_SUPABASE_URL}/auth/v1/${path}`, {
    method: 'POST',
    headers: {
      apikey: CONTENT_BANK_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.msg || data?.message || data?.error_description || data?.error || `Authentication failed (${response.status})`);
  }
  return data;
}

export async function signInContentAdmin(email: string, password: string): Promise<AdminAuthResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) throw new Error('Enter admin email and password.');

  const data = await authRequest('token?grant_type=password', {
    email: cleanEmail,
    password,
  });

  const session = normalizeSession(data);
  if (!session) throw new Error('Supabase did not return a login session.');
  saveSession(session);

  return {
    email: data?.user?.email || cleanEmail,
    needsEmailConfirmation: false,
  };
}

export async function signUpContentAdmin(email: string, password: string): Promise<AdminAuthResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) throw new Error('Enter admin email and password.');
  if (password.length < 8) throw new Error('Use a password with at least 8 characters.');

  const data = await authRequest('signup', {
    email: cleanEmail,
    password,
  });

  const session = normalizeSession(data);
  if (session) saveSession(session);

  return {
    email: data?.user?.email || cleanEmail,
    needsEmailConfirmation: !session,
  };
}

export function signOutContentAdmin() {
  saveSession(null);
}

export function getCachedAdminEmail(): string | null {
  return readSession()?.user?.email || null;
}

async function refreshSession(session: StoredSession): Promise<StoredSession | null> {
  if (!session.refresh_token) return null;
  try {
    const data = await authRequest('token?grant_type=refresh_token', {
      refresh_token: session.refresh_token,
    });
    const refreshed = normalizeSession(data);
    if (!refreshed) return null;
    saveSession(refreshed);
    return refreshed;
  } catch {
    saveSession(null);
    return null;
  }
}

export async function getContentAdminAccessToken(): Promise<string | null> {
  let session = readSession();
  if (!session) return null;

  if (Date.now() >= session.expires_at) {
    session = await refreshSession(session);
  }

  return session?.access_token || null;
}
