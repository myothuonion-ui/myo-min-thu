export interface ApiKeys {
  gemini: string;
  glm: string;
  cfAccountId: string;
  cfToken: string;
}

declare global {
  interface Window {
    mtDesktop?: {
      glmChat: (payload: any) => Promise<any>;
      generateImage: (payload: any) => Promise<any>;
      secureGet: (key: string) => Promise<string | null>;
      secureSet: (key: string, value: string) => Promise<boolean>;
      secureRemove: (key: string) => Promise<boolean>;
      openExternal: (url: string) => Promise<boolean>;
      platform: string;
    };
  }
}

const STORE_KEY = 'mt_eps_api_keys';

export async function loadApiKeys(): Promise<ApiKeys> {
  const empty: ApiKeys = { gemini: '', glm: '', cfAccountId: '', cfToken: '' };
  try {
    if (window.mtDesktop) {
      const raw = await window.mtDesktop.secureGet(STORE_KEY);
      return raw ? { ...empty, ...JSON.parse(raw) } : empty;
    }
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return { ...empty, ...JSON.parse(raw) };
    const migrated = {
      gemini: localStorage.getItem('user_gemini_api_key') || '',
      glm: localStorage.getItem('user_glm_api_key') || '',
      cfAccountId: localStorage.getItem('user_cf_account_id') || '',
      cfToken: localStorage.getItem('user_cf_api_token') || ''
    };
    if (Object.values(migrated).some(Boolean)) localStorage.setItem(STORE_KEY, JSON.stringify(migrated));
    return migrated;
  } catch {
    return empty;
  }
}

export async function saveApiKeys(keys: ApiKeys): Promise<void> {
  const raw = JSON.stringify(keys);
  if (window.mtDesktop) {
    await window.mtDesktop.secureSet(STORE_KEY, raw);
    return;
  }
  localStorage.setItem(STORE_KEY, raw);
}
