import { getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth, GoogleAuthProvider } from 'firebase/auth';

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

const CUSTOM_AUTH_DOMAINS: string[] = [];

const resolvedAuthDomain =
  typeof window !== 'undefined' &&
  window.location?.host &&
  CUSTOM_AUTH_DOMAINS.includes(window.location.host)
    ? window.location.host
    : DEFAULT_FIREBASE_CONFIG.authDomain;

export const firebaseConfig = {
  ...DEFAULT_FIREBASE_CONFIG,
  authDomain: resolvedAuthDomain,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId
);

const app = isFirebaseConfigured
  ? getApps().length > 0
    ? getApp()
    : initializeApp(firebaseConfig)
  : null;

export const auth: Auth | null = app ? getAuth(app) : null;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

async function getValidIdToken(): Promise<string> {
  if (!auth) {
    throw new Error('Firebase is not configured.');
  }
  const firebaseAuth = auth;
  let user = firebaseAuth.currentUser;
  if (!user) {
    user = await new Promise((resolve) => {
      let settled = false;
      const unsub = firebaseAuth.onAuthStateChanged((u) => {
        if (u && !settled) {
          settled = true;
          unsub();
          resolve(u);
        }
      });
      setTimeout(() => {
        if (!settled) {
          settled = true;
          unsub();
          resolve(null);
        }
      }, 5000);
    });
  }

  if (!user) {
    throw new Error('Please reload the page and try again.');
  }

  try {
    const token = await user.getIdToken();
    if (!token) {
      throw new Error('Please reload the page and try again.');
    }
    return token;
  } catch {
    throw new Error('Please reload the page and try again.');
  }
}

export function getByokKey(): string {
  try {
    return (
      (typeof window !== 'undefined' &&
        sessionStorage.getItem('sticker_foundry_byok')) ||
      ''
    ).trim();
  } catch {
    return '';
  }
}

export function setByokKey(key: string): void {
  try {
    const trimmed = (key || '').trim();
    if (trimmed) {
      sessionStorage.setItem('sticker_foundry_byok', trimmed);
    } else {
      sessionStorage.removeItem('sticker_foundry_byok');
    }
  } catch {}
}

export async function fetchWithAuth(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (auth) {
    const token = await getValidIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  }

  const byok = getByokKey();
  if (byok) {
    headers.set('X-Gemini-Api-Key', byok);
  }

  const timeoutSignal =
    typeof AbortSignal !== 'undefined' &&
    typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(90000)
      : null;

  let signal = init.signal;
  if (timeoutSignal) {
    if (signal && typeof AbortSignal.any === 'function') {
      signal = AbortSignal.any([signal, timeoutSignal]);
    } else {
      signal = timeoutSignal;
    }
  }

  const execute = async (): Promise<Response> => {
    try {
      return await fetch(input, { ...init, headers, signal });
    } catch (err: any) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new Error('Making your stickers took too long. Try again.');
      }
      throw err;
    }
  };

  let res = await execute();
  if (res.status === 401 && auth?.currentUser) {
    try {
      const refreshedToken = await auth.currentUser.getIdToken(true);
      headers.set('Authorization', `Bearer ${refreshedToken}`);
      res = await execute();
    } catch (err: any) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new Error('Making your stickers took too long. Try again.');
      }
    }
  }

  return res;
}

export const rtdbBaseUrl = DEFAULT_FIREBASE_CONFIG.databaseURL.replace(/\/$/, '');

export async function dbGet<T = any>(
  path: string,
  signal?: AbortSignal
): Promise<T | null> {
  if (!rtdbBaseUrl) {
    throw new Error('Firebase Realtime Database is not configured.');
  }
  const cleanPath = path.replace(/^\//, '');
  let url = `${rtdbBaseUrl}/${cleanPath}.json`;

  if (auth?.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      url += `?auth=${encodeURIComponent(token)}`;
    } catch (err) {
      console.warn('Failed to get ID token for dbGet:', err);
    }
  }

  const res = await fetch(url, { method: 'GET', signal });
  if (!res.ok) {
    let message = `RTDB request failed with status ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) {
        message =
          typeof body.error === 'string'
            ? body.error
            : JSON.stringify(body.error);
      }
    } catch {}
    const err: any = new Error(message);
    err.status = res.status;
    throw err;
  }

  return ((await res.json()) as T) ?? null;
}

export async function dbPatch(
  updates: Record<string, unknown>,
  signal?: AbortSignal
): Promise<null> {
  if (!rtdbBaseUrl || !auth?.currentUser) {
    const err: any = new Error('Authentication required to patch database');
    err.status = 401;
    throw err;
  }

  const token = await auth.currentUser.getIdToken();
  const url = `${rtdbBaseUrl}/.json?auth=${encodeURIComponent(token)}&print=silent`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
    signal,
  });

  if (!res.ok) {
    let message = `RTDB patch failed with status ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) {
        message =
          typeof body.error === 'string'
            ? body.error
            : JSON.stringify(body.error);
      }
    } catch {}
    const err: any = new Error(message);
    err.status = res.status;
    throw err;
  }

  return null;
}

function redactPii(input: unknown): unknown {
  if (input == null) return undefined;
  if (typeof input !== 'object') {
    return String(input).replace(
      /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
      '[REDACTED_EMAIL]'
    );
  }
  try {
    const clone: any = Array.isArray(input) ? [...input] : { ...input };
    for (const key of Object.keys(clone)) {
      const lower = key.toLowerCase();
      if (
        lower === 'email' ||
        lower === 'uid' ||
        lower === 'userid' ||
        lower === 'user_id' ||
        lower === 'token' ||
        lower === 'refreshtoken' ||
        lower === 'accesstoken'
      ) {
        delete clone[key];
      } else if (typeof clone[key] === 'object' && clone[key] !== null) {
        clone[key] = redactPii(clone[key]);
      } else if (typeof clone[key] === 'string') {
        clone[key] = clone[key].replace(
          /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
          '[REDACTED_EMAIL]'
        );
      }
    }
    return clone;
  } catch {
    return undefined;
  }
}

export function authLog(
  message: string,
  details?: unknown,
  level: 'info' | 'warn' | 'error' = 'info'
): void {
  const safeDetails = redactPii(details);
  const label = `[Auth] ${message}`;
  if (level === 'error') {
    safeDetails !== undefined
      ? console.error(label, safeDetails)
      : console.error(label);
  } else if (level === 'warn') {
    safeDetails !== undefined
      ? console.warn(label, safeDetails)
      : console.warn(label);
  } else {
    safeDetails !== undefined
      ? console.log(label, safeDetails)
      : console.log(label);
  }
}
