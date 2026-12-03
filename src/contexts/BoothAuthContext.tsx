import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  User,
} from 'firebase/auth';
import {
  BoothAccess,
  BoothConfig,
  BoothMode,
  PrintJob,
  SendSheetOptions,
} from '../types';
import { auth, authLog, dbGet, dbPatch, googleProvider } from '../services/firebase';
import { trackMetric } from '../services/analytics';
import { validatePrintSheetForBooth } from '../services/imageProcessing';
import {
  encodeSheetForBooth,
  estimateBase64DecodedBytes,
  logSheetEncoding,
  supportsLosslessWebpBoothVersion,
} from '../services/sheetEncoder';

export const BOOTH_ID_REGEX = /^(?=.{2,35}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function formatAuthError(code?: string | null): string | null {
  if (
    !code ||
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return null;
  }
  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported' ||
    code === 'auth/internal-error'
  ) {
    return 'Open this page in Chrome or Safari to sign in.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the sign-in window. Allow pop-ups or try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return (
      "Google sign-in isn't set up for this address yet (" +
      window.location.host +
      '). Ask the booth owner to add it under Authentication > Authorized domains in Firebase.'
    );
  }
  if (code === 'auth/operation-not-allowed') {
    return "Google sign-in is turned off for this booth's project.";
  }
  if (code === 'auth/network-request-failed') {
    return 'No connection. Check your internet and try again.';
  }
  if (code.startsWith('auth/')) {
    return "Sign-in didn't work. Try again.";
  }
  return code;
}

export function isBoothOffline(booth: BoothConfig | null): boolean {
  const heartbeatAt = booth?.console?.heartbeatAt;
  if (typeof heartbeatAt !== 'number') return true;
  const tsMs = heartbeatAt < 1e12 ? heartbeatAt * 1000 : heartbeatAt;
  return Date.now() - tsMs > 120 * 1000;
}

function isRunningInIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

function generateJobId(): string {
  const chars =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 20; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function normalizeSlipCode(raw?: string | null): string {
  return (raw || '').replace(/[\s\-_]/g, '').toUpperCase();
}

export async function verifyBoothCode(
  boothId: string,
  rawCode: string
): Promise<{ valid: boolean; error?: string; normalizedCode?: string }> {
  const code = normalizeSlipCode(rawCode);
  if (!code || code.length !== 8 || !/^[A-Z0-9]{8}$/.test(code)) {
    return {
      valid: false,
      error: 'Please enter the 8-character code from your slip.',
    };
  }
  if (/[O0I1L]/.test(code)) {
    return {
      valid: false,
      error:
        'Code contains invalid characters (O, 0, I, 1, and L are never used). Check your slip.',
    };
  }

  try {
    const entry = await dbGet<{ used?: boolean; unlimited?: boolean }>(
      `codes/${boothId}/${code}`
    );
    if (entry === null) {
      return {
        valid: false,
        error: 'This code is not valid. Check the slip you were given.',
      };
    }
    if (entry?.used === true && entry?.unlimited !== true) {
      return {
        valid: false,
        error: 'This code has already been used.',
      };
    }
    return { valid: true, normalizedCode: code };
  } catch (err) {
    console.warn('Code verification check failed, letting send decide:', err);
    return { valid: true, normalizedCode: code };
  }
}

export function getEffectiveBoothMode(booth?: BoothConfig | null): BoothMode {
  const rawMode: BoothMode =
    booth?.mode === 'drop' || booth?.mode === 'vibe' ? booth.mode : 'normal';
  const access: BoothAccess = booth?.access || 'codes';
  return rawMode === 'vibe' && access === 'google' ? 'normal' : rawMode;
}

interface BoothAuthContextValue {
  user: User | null;
  authLoading: boolean;
  authError: string | null;
  anonAuthFailed: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
  boothId: string | null;
  setBoothId: (id: string | null) => void;
  booth: BoothConfig | null;
  boothOffline: boolean;
  boothLoading: boolean;
  boothNotFound: boolean;
  boothError: string | null;
  retryBoothSubscription: () => void;
  boothAccess: BoothAccess;
  sheetsPerPerson: number;
  googleSheetsLeft: number | null;
  activeJobId: string | null;
  activeJob: PrintJob | null;
  clearActiveJob: () => void;
  mySheets: PrintJob[];
  mySheetsLoading: boolean;
  checkBoothAvailability: (boothOverride?: BoothConfig | null) => string | null;
  sendSheetToPrinter: (
    sheetDataUrl: string,
    guestName: string,
    boothIdOverride?: string | null,
    slipCode?: string,
    options?: SendSheetOptions
  ) => Promise<string>;
  verifyBoothCode: typeof verifyBoothCode;
}

const BoothAuthContext = createContext<BoothAuthContextValue | null>(null);

export function BoothAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [anonAuthFailed, setAnonAuthFailed] = useState(false);

  const [boothId, setBoothIdState] = useState<string | null>(() => {
    try {
      if (typeof window !== 'undefined') {
        const fromQuery = new URLSearchParams(window.location.search).get(
          'booth'
        );
        if (fromQuery && BOOTH_ID_REGEX.test(fromQuery)) {
          sessionStorage.setItem('booth_id', fromQuery);
          return fromQuery;
        }
        const fromSession = sessionStorage.getItem('booth_id');
        if (fromSession && BOOTH_ID_REGEX.test(fromSession)) {
          return fromSession;
        }
      }
    } catch (err) {
      console.error('Failed to read booth ID:', err);
    }
    return null;
  });

  const setBoothId = useCallback((nextId: string | null) => {
    setBoothIdState(nextId);
    try {
      if (nextId && BOOTH_ID_REGEX.test(nextId)) {
        sessionStorage.setItem('booth_id', nextId);
      } else {
        sessionStorage.removeItem('booth_id');
      }
    } catch {}
  }, []);

  const [booth, setBooth] = useState<BoothConfig | null>(null);
  const [statusFetchedOnce, setStatusFetchedOnce] = useState(false);
  const [boothLoading, setBoothLoading] = useState(!!boothId);
  const [boothNotFound, setBoothNotFound] = useState(false);
  const [boothError, setBoothError] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);

  useEffect(() => {
    setStatusFetchedOnce(false);
  }, [boothId]);

  const retryBoothSubscription = useCallback(() => {
    setBoothError(null);
    setRetryCounter((c) => c + 1);
  }, []);

  const [activeJobId, setActiveJobId] = useState<string | null>(() =>
    !boothId || typeof window === 'undefined'
      ? null
      : localStorage.getItem(`booth_active_job_${boothId}`)
  );
  const [activeJob, setActiveJob] = useState<PrintJob | null>(null);
  const [mySheets, setMySheets] = useState<PrintJob[]>([]);
  const [mySheetsLoading, setMySheetsLoading] = useState(false);
  const [mySheetsRefreshCount, setMySheetsRefreshCount] = useState(0);
  const mySheetsCacheRef = useRef<Map<string, PrintJob>>(new Map());
  const mySheetsScopeRef = useRef('');

  const bumpMySheetsRefresh = useCallback(() => {
    setMySheetsRefreshCount((c) => c + 1);
  }, []);

  // Auth initialization & anonymous fallback
  useEffect(() => {
    let mounted = true;
    if (!auth) {
      setAuthLoading(false);
      return;
    }
    const firebaseAuth = auth;
    authLog('BoothAuthContext auth initialized');

    if (
      typeof window !== 'undefined' &&
      (sessionStorage.getItem('pending_google_redirect') === '1' ||
        Object.keys(sessionStorage).some((k) => k.includes('pendingRedirect')))
    ) {
      try {
        sessionStorage.removeItem('pending_google_redirect');
      } catch {}

      getRedirectResult(firebaseAuth)
        .then((cred) => {
          if (cred?.user && mounted) {
            setUser(cred.user);
            setAuthLoading(false);
            setAnonAuthFailed(false);
          }
        })
        .catch((err: any) => {
          if (err?.code === 'auth/unauthorized-domain') {
            authLog(
              'getRedirectResult unauthorized-domain (ignored)',
              undefined,
              'info'
            );
            return;
          }
          authLog(
            'getRedirectResult error',
            { code: err?.code, message: err?.message },
            'error'
          );
          if (mounted) {
            const msg = formatAuthError(err?.code);
            if (msg) setAuthError(msg);
          }
        });
    }

    const unsub = onAuthStateChanged(
      firebaseAuth,
      (firebaseUser) => {
        if (!mounted) return;
        if (firebaseUser) {
          setUser(firebaseUser);
          setAuthLoading(false);
          setAnonAuthFailed(false);
        } else {
          signInAnonymously(firebaseAuth)
            .then((cred) => {
              if (mounted && cred.user) {
                setUser(cred.user);
                setAuthLoading(false);
                setAnonAuthFailed(false);
              }
            })
            .catch((err) => {
              console.error('Anonymous sign-in failed:', err);
              if (mounted) {
                setUser(null);
                setAuthLoading(false);
                setAnonAuthFailed(true);
              }
            });
        }
      },
      (err: any) => {
        console.error('onAuthStateChanged error:', err);
        if (mounted) {
          const msg = formatAuthError(err?.code) || err.message;
          setAuthError(msg);
          setAuthLoading(false);
        }
      }
    );

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!boothId) {
      setActiveJobId(null);
      return;
    }
    setActiveJobId(localStorage.getItem(`booth_active_job_${boothId}`));
  }, [boothId]);

  // Recover in-flight job if tab reloaded mid-send
  useEffect(() => {
    if (!boothId || activeJobId || !user?.uid) return;
    try {
      const raw = localStorage.getItem(`booth_pending_job_${boothId}`);
      if (!raw) return;
      const pending = JSON.parse(raw);
      if (pending?.jobId) {
        dbGet<Omit<PrintJob, 'id'>>(`jobs/${boothId}/${pending.jobId}`)
          .then((jobData) => {
            if (jobData) {
              localStorage.setItem(`booth_active_job_${boothId}`, pending.jobId);
              if (pending?.fp) {
                localStorage.setItem(`booth_sent_sheet_${boothId}`, pending.fp);
              }
              localStorage.removeItem(`booth_pending_job_${boothId}`);
              setActiveJobId(pending.jobId);
              setActiveJob({ id: pending.jobId, ...jobData });
            }
          })
          .catch((err) => {
            console.warn('Failed checking pending job:', err);
          });
      }
    } catch (err) {
      console.warn('Invalid pending job data:', err);
    }
  }, [boothId, activeJobId, user?.uid]);

  // Poll booth configuration
  const loadedBoothRef = useRef<string | null>(null);
  useEffect(() => {
    if (!boothId || !BOOTH_ID_REGEX.test(boothId)) {
      loadedBoothRef.current = null;
      setBooth(null);
      setBoothLoading(false);
      setBoothNotFound(false);
      setBoothError(null);
      return;
    }

    if (loadedBoothRef.current !== boothId) {
      setBoothLoading(true);
    }
    setBoothError(null);

    const controller = new AbortController();
    let inFlight = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    const fetchBooth = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const data = await dbGet<BoothConfig>(
          `booths/${boothId}`,
          controller.signal
        );
        if (data === null) {
          loadedBoothRef.current = null;
          setBooth(null);
          setBoothNotFound(true);
          setBoothLoading(false);
        } else {
          loadedBoothRef.current = boothId;
          setBooth((prev) => ({
            ...data,
            printed: prev?.printed ?? data.printed,
            console: prev?.console ?? data.console,
          }));
          setBoothNotFound(false);
          setBoothLoading(false);
          setBoothError(null);
          if (data.name && typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('booth-name-loaded', { detail: data.name })
            );
          }
        }
      } catch (err: any) {
        if (err.name === 'AbortError') return;
        if (err.status === 404) {
          loadedBoothRef.current = null;
          setBooth(null);
          setBoothNotFound(true);
        } else {
          console.error('Booth fetch error:', err);
          setBoothError(
            err.message || "We couldn't reach the booth. Check your connection."
          );
        }
        setBoothLoading(false);
      } finally {
        inFlight = false;
      }
    };

    const startPolling = () => {
      fetchBooth();
      if (!interval) {
        interval = setInterval(fetchBooth, 60000);
      }
    };

    const stopPolling = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    if (typeof document !== 'undefined' && !document.hidden) {
      startPolling();
    }

    const onVisibility = () => {
      if (document.hidden) stopPolling();
      else startPolling();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      stopPolling();
      controller.abort();
    };
  }, [boothId, retryCounter]);

  // Poll booth printer console heartbeat/status
  useEffect(() => {
    if (!boothId || !BOOTH_ID_REGEX.test(boothId)) return;

    const controller = new AbortController();
    let inFlight = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    const fetchStatus = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const statusData = await dbGet<any>(
          `status/${boothId}`,
          controller.signal
        );
        setBooth((prev) =>
          prev
            ? statusData
              ? {
                  ...prev,
                  printed:
                    typeof statusData.printed === 'number'
                      ? statusData.printed
                      : prev.printed,
                  console: {
                    heartbeatAt: statusData.at,
                    printersReady: statusData.printersReady,
                    printersTotal: statusData.printersTotal,
                    queueLength: statusData.queueLength,
                    waitingReason: statusData.waitingReason,
                  },
                }
              : { ...prev, console: undefined }
            : prev
        );
        setStatusFetchedOnce(true);
      } catch (err: any) {
        if (err.name === 'AbortError') return;
        console.warn('Status fetch error:', err);
      } finally {
        inFlight = false;
      }
    };

    const startPolling = () => {
      fetchStatus();
      if (!interval) {
        interval = setInterval(fetchStatus, 30000);
      }
    };

    const stopPolling = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    if (typeof document !== 'undefined' && !document.hidden) {
      startPolling();
    }

    const onVisibility = () => {
      if (document.hidden) stopPolling();
      else startPolling();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      stopPolling();
      controller.abort();
    };
  }, [boothId, retryCounter]);

  // Poll active print job status every 3s
  const trackedJobStatusesRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!boothId || !BOOTH_ID_REGEX.test(boothId) || !activeJobId) {
      setActiveJob(null);
      return;
    }

    const controller = new AbortController();
    let inFlight = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    const fetchActiveJob = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const data = await dbGet<Omit<PrintJob, 'id'>>(
          `jobs/${boothId}/${activeJobId}`,
          controller.signal
        );
        if (data) {
          const job: PrintJob = { id: activeJobId, ...data };
          setActiveJob(job);

          const statusKey = `${activeJobId}:${job.status}`;
          if (!trackedJobStatusesRef.current.has(statusKey)) {
            if (job.status === 'printed') {
              trackedJobStatusesRef.current.add(statusKey);
              trackMetric('print_completed', boothId);
            } else if (job.status === 'rejected') {
              trackedJobStatusesRef.current.add(statusKey);
              trackMetric('print_rejected', boothId);
            } else if (job.status === 'needs_attention') {
              trackedJobStatusesRef.current.add(statusKey);
              trackMetric('print_needs_attention', boothId);
            }
          }

          if (
            job.status === 'printed' ||
            job.status === 'rejected' ||
            job.status === 'cancelled'
          ) {
            stopPolling();
          }
        } else {
          setActiveJob(null);
        }
      } catch (err: any) {
        if (err.name === 'AbortError') return;
        console.warn('Active job fetch error:', err);
      } finally {
        inFlight = false;
      }
    };

    const startPolling = () => {
      fetchActiveJob();
      if (!interval) {
        interval = setInterval(fetchActiveJob, 3000);
      }
    };

    const stopPolling = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    if (typeof document !== 'undefined' && !document.hidden) {
      startPolling();
    }

    const onVisibility = () => {
      if (document.hidden) stopPolling();
      else startPolling();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      stopPolling();
      controller.abort();
    };
  }, [boothId, activeJobId]);

  // Poll user's sheets for Google-access booths
  useEffect(() => {
    const isGoogleBooth = booth?.access === 'google';
    const isGoogleUser = !!(user && !user.isAnonymous && user.uid);
    const scopeKey = `${boothId}_${user?.uid || ''}`;

    if (mySheetsScopeRef.current !== scopeKey) {
      mySheetsCacheRef.current.clear();
      mySheetsScopeRef.current = scopeKey;
    }

    if (
      !boothId ||
      !BOOTH_ID_REGEX.test(boothId) ||
      !isGoogleBooth ||
      !isGoogleUser
    ) {
      setMySheets([]);
      setMySheetsLoading(false);
      return;
    }

    const controller = new AbortController();
    let inFlight = false;
    let interval: ReturnType<typeof setInterval> | null = null;
    const storageKey = `booth_my_sheets_${boothId}`;

    let initialIds: string[] = [];
    try {
      initialIds = JSON.parse(localStorage.getItem(storageKey) || '[]');
    } catch {}

    if (initialIds.length === 0) {
      setMySheets([]);
      setMySheetsLoading(false);
      return;
    }

    setMySheetsLoading(true);

    const fetchMySheets = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        let jobIds: string[] = [];
        try {
          jobIds = JSON.parse(localStorage.getItem(storageKey) || '[]');
        } catch {}

        if (jobIds.length === 0) {
          mySheetsCacheRef.current.clear();
          setMySheets([]);
          setMySheetsLoading(false);
          return;
        }

        const cache = mySheetsCacheRef.current;
        const pendingIds = jobIds.filter((jid) => {
          const cached = cache.get(jid);
          return cached
            ? cached.status !== 'printed' &&
                cached.status !== 'rejected' &&
                cached.status !== 'cancelled'
            : true;
        });

        if (pendingIds.length > 0) {
          await Promise.all(
            pendingIds.map(async (jid) => {
              try {
                const data = await dbGet<Omit<PrintJob, 'id'>>(
                  `jobs/${boothId}/${jid}`,
                  controller.signal
                );
                if (data) {
                  cache.set(jid, { id: jid, ...data });
                }
              } catch (err: any) {
                if (err.name === 'AbortError') throw err;
                console.warn(`Failed fetching job ${jid}:`, err);
              }
            })
          );
        }

        const resolved: PrintJob[] = [];
        for (const jid of jobIds) {
          const item = cache.get(jid);
          if (item) resolved.push(item);
        }
        resolved.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setMySheets(resolved);
        setMySheetsLoading(false);

        const anyActive = resolved.some(
          (j) =>
            j.status !== 'printed' &&
            j.status !== 'rejected' &&
            j.status !== 'cancelled'
        );
        if (!anyActive && resolved.length >= jobIds.length) {
          stopPolling();
        }
      } catch (err: any) {
        if (err.name === 'AbortError') return;
        console.warn('My sheets fetch error:', err);
        setMySheetsLoading(false);
      } finally {
        inFlight = false;
      }
    };

    const startPolling = () => {
      fetchMySheets();
      if (!interval) {
        interval = setInterval(fetchMySheets, 3000);
      }
    };

    const stopPolling = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    if (typeof document !== 'undefined' && !document.hidden) {
      startPolling();
    }

    const onVisibility = () => {
      if (document.hidden) stopPolling();
      else startPolling();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      stopPolling();
      controller.abort();
    };
  }, [
    boothId,
    user?.uid,
    user?.isAnonymous,
    booth?.access,
    mySheetsRefreshCount,
  ]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    if (!auth) {
      setAuthError('Firebase is not configured.');
      return null;
    }
    const firebaseAuth = auth;
    const inIframe = isRunningInIframe();
    try {
      const cred = await signInWithPopup(firebaseAuth, googleProvider);
      if (cred?.user) {
        setUser(cred.user);
        setAuthLoading(false);
        trackMetric('sign_in_google_ok', boothId);
      }
      return cred.user;
    } catch (err: any) {
      console.warn('Google sign-in failed with error code:', err?.code, err);
      if (err?.code === 'auth/popup-blocked' && !inIframe) {
        try {
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('pending_google_redirect', '1');
          }
          await signInWithRedirect(firebaseAuth, googleProvider);
          return null;
        } catch (redirectErr: any) {
          if (typeof window !== 'undefined') {
            sessionStorage.removeItem('pending_google_redirect');
          }
          console.warn(
            'Google redirect sign-in failed with error code:',
            redirectErr?.code,
            redirectErr
          );
          setAuthError(redirectErr?.code || 'auth/unknown');
          trackMetric('sign_in_google_fail', boothId);
          return null;
        }
      }
      setAuthError(err?.code || 'auth/unknown');
      trackMetric('sign_in_google_fail', boothId);
      return null;
    }
  }, [boothId]);

  const signOut = useCallback(async () => {
    if (!auth) return;
    try {
      await firebaseSignOut(auth);
      const anonCred = await signInAnonymously(auth);
      setUser(anonCred.user);
    } catch (err) {
      console.error('Sign out error:', err);
    }
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const clearActiveJob = useCallback(() => {
    if (boothId) {
      localStorage.removeItem(`booth_active_job_${boothId}`);
    }
    setActiveJobId(null);
    setActiveJob(null);
  }, [boothId]);

  const boothAccess: BoothAccess = booth?.access || 'codes';
  const sheetsPerPerson = booth?.sheetsPerPerson ?? 0;

  const googleSheetsLeft = useMemo(() => {
    if (
      !user ||
      user.isAnonymous ||
      boothAccess !== 'google' ||
      sheetsPerPerson <= 0
    ) {
      return null;
    }
    const usedCount = mySheets.filter(
      (j) => j.status !== 'rejected' && j.status !== 'cancelled'
    ).length;
    return Math.max(0, sheetsPerPerson - usedCount);
  }, [user, boothAccess, sheetsPerPerson, mySheets]);

  const checkBoothAvailability = useCallback(
    (boothOverride?: BoothConfig | null): string | null => {
      const target = boothOverride !== undefined ? boothOverride : booth;
      if (!target) return 'Booth configuration not loaded.';
      if (target.paused) return 'Printing is paused at this booth right now.';
      if (target.mode && target.mode !== 'normal' && target.mode !== 'drop') {
        return 'This booth is not accepting standard print submissions.';
      }
      const maxWaiting = target.maxWaiting ?? 0;
      const queueLen = target.console?.queueLength ?? 0;
      if (maxWaiting > 0 && queueLen >= maxWaiting) {
        return `Queue is currently full (${queueLen}/${maxWaiting}). Please wait a minute and try again.`;
      }
      return null;
    },
    [booth]
  );

  const sendSheetToPrinter = useCallback(
    async (
      sheetDataUrl: string,
      guestName: string,
      boothIdOverride?: string | null,
      slipCode?: string,
      options?: SendSheetOptions
    ): Promise<string> => {
      const targetBoothId = boothIdOverride || boothId;
      if (!targetBoothId) {
        throw new Error('No booth selected. Connect to a booth first.');
      }

      const cleanTitle = (guestName || '').trim().slice(0, 60);
      if (!cleanTitle) {
        throw new Error('Please enter your name before sending to the printer.');
      }

      let freshBooth: BoothConfig | null = null;
      let freshStatus: any = null;
      try {
        [freshBooth, freshStatus] = await Promise.all([
          dbGet<BoothConfig>(`booths/${targetBoothId}`),
          dbGet<any>(`status/${targetBoothId}`).catch(() => null),
        ]);
      } catch (err) {
        console.warn('Failed to fetch fresh booth before send:', err);
      }

      if (!freshBooth) {
        throw new Error('This booth does not exist or has been closed.');
      }

      freshBooth.console = freshStatus
        ? {
            heartbeatAt: freshStatus.at,
            printersReady: freshStatus.printersReady,
            printersTotal: freshStatus.printersTotal,
            queueLength: freshStatus.queueLength,
            waitingReason: freshStatus.waitingReason,
          }
        : undefined;
      if (typeof freshStatus?.printed === 'number') {
        freshBooth.printed = freshStatus.printed;
      }

      const unavailableReason = checkBoothAvailability(freshBooth);
      if (unavailableReason) {
        throw new Error(unavailableReason);
      }

      const access: BoothAccess = freshBooth.access || 'codes';
      let normalizedCode: string | undefined;

      if (access === 'codes') {
        if (!slipCode) {
          throw new Error('Please enter your 8-digit code from your slip.');
        }
        const check = await verifyBoothCode(targetBoothId, slipCode);
        if (!check.valid) {
          throw new Error(check.error || 'Invalid slip code.');
        }
        normalizedCode = check.normalizedCode;
      }

      if (!auth) {
        throw new Error('Firebase is not configured for booth printing.');
      }
      let currentUser = auth.currentUser;
      if (!currentUser) {
        try {
          currentUser = (await signInAnonymously(auth)).user;
          setUser(currentUser);
        } catch {
          throw new Error(
            "Couldn't connect to the booth. Check your internet and try again."
          );
        }
      }

      if (access === 'google') {
        if (!currentUser || currentUser.isAnonymous || !currentUser.email) {
          throw new Error(
            'You must be signed in with Google to print at this booth.'
          );
        }
        const limit = freshBooth.sheetsPerPerson ?? 0;
        const used = mySheets.filter(
          (j) => j.status !== 'rejected' && j.status !== 'cancelled'
        ).length;
        if (limit > 0 && used >= limit) {
          throw new Error(
            `You have reached the limit of ${limit} sheet(s) at this booth.`
          );
        }
      }

      if ((options?.source || 'generated') === 'generated') {
        const validation = await validatePrintSheetForBooth(sheetDataUrl, 40);
        if (!validation.valid) {
          throw new Error(
            validation.reason ||
              'Artwork is too close to the edges. Please adjust spacing.'
          );
        }
      }

      let encodedSheet: {
        dataUrl: string;
        bytes: number;
        format: 'png' | 'webp';
        reason?: string;
      };

      if (supportsLosslessWebpBoothVersion(freshStatus?.version)) {
        encodedSheet = await encodeSheetForBooth(
          options?.fp ?? '',
          sheetDataUrl,
          5000
        );
      } else {
        const pngBytes = estimateBase64DecodedBytes(sheetDataUrl);
        encodedSheet = {
          dataUrl: sheetDataUrl,
          bytes: pngBytes,
          format: 'png',
          reason: 'booth-version',
        };
        logSheetEncoding('png', pngBytes, pngBytes, 0, 'booth-version');
      }

      const rawBase64 = encodedSheet.dataUrl.replace(
        /^data:image\/(?:png|webp);base64,/,
        ''
      );
      const pad = rawBase64.endsWith('==') ? 2 : rawBase64.endsWith('=') ? 1 : 0;
      const byteSize = Math.max(
        0,
        Math.floor((rawBase64.length * 3) / 4) - pad
      );

      if (byteSize > 7340032) {
        throw new Error('This sheet is too large to send (7 MB maximum).');
      }

      const jobId = options?.jobId || generateJobId();
      if (!freshBooth.eventId) {
        throw new Error('This booth is not set up for printing yet.');
      }

      const jobRecord: Record<string, any> = {
        uid: currentUser.uid,
        title: cleanTitle,
        eventId: freshBooth.eventId,
        status: 'submitted',
        bytes: byteSize,
        createdAt: { '.sv': 'timestamp' },
        updatedAt: { '.sv': 'timestamp' },
      };

      if (access === 'codes' && normalizedCode) {
        jobRecord.code = normalizedCode;
      }
      if (access === 'google' && currentUser?.email) {
        jobRecord.email = currentUser.email;
      }

      const patchPayload: Record<string, unknown> = {
        [`jobs/${targetBoothId}/${jobId}`]: jobRecord,
        [`sheets/${targetBoothId}/${jobId}`]: rawBase64,
        [`queue/${targetBoothId}/${jobId}`]: { '.sv': 'timestamp' },
      };

      try {
        localStorage.setItem(
          `booth_pending_job_${targetBoothId}`,
          JSON.stringify({ jobId, fp: options?.fp || null })
        );
      } catch {}

      try {
        await dbPatch(patchPayload);
      } catch (err: any) {
        console.error('dbPatch failed:', err);
        if (err?.status === 401) {
          try {
            localStorage.removeItem(`booth_pending_job_${targetBoothId}`);
          } catch {}
          try {
            const [refetchedBooth, refetchedStatus] = await Promise.all([
              dbGet<BoothConfig>(`booths/${targetBoothId}`),
              dbGet<any>(`status/${targetBoothId}`),
            ]);
            if (refetchedBooth) {
              setBooth({
                ...refetchedBooth,
                printed:
                  typeof refetchedStatus?.printed === 'number'
                    ? refetchedStatus.printed
                    : refetchedBooth.printed,
                console: refetchedStatus
                  ? {
                      heartbeatAt: refetchedStatus.at,
                      printersReady: refetchedStatus.printersReady,
                      printersTotal: refetchedStatus.printersTotal,
                      queueLength: refetchedStatus.queueLength,
                      waitingReason: refetchedStatus.waitingReason,
                    }
                  : undefined,
              });
            }
          } catch (refreshErr) {
            console.warn(
              'Failed re-fetching booth and status after 401:',
              refreshErr
            );
          }
          retryBoothSubscription();
          trackMetric('print_error', targetBoothId);
          throw new Error(
            "The booth didn't accept this sheet. Reloading the booth…"
          );
        }

        try {
          const checkJob = await dbGet(`jobs/${targetBoothId}/${jobId}`);
          if (!checkJob) throw err;
        } catch {
          trackMetric('print_error', targetBoothId);
          throw new Error(err?.message || 'Failed to send sheet to printer.');
        }
      }

      trackMetric('print_submitted', targetBoothId);
      trackMetric(
        encodedSheet.format === 'webp'
          ? 'print_format_webp'
          : 'print_format_png',
        targetBoothId
      );

      try {
        localStorage.removeItem(`booth_pending_job_${targetBoothId}`);
      } catch {}
      localStorage.setItem(`booth_active_job_${targetBoothId}`, jobId);
      if (options?.fp) {
        localStorage.setItem(`booth_sent_sheet_${targetBoothId}`, options.fp);
      }

      const localJob: PrintJob = {
        id: jobId,
        uid: jobRecord.uid,
        title: jobRecord.title,
        eventId: jobRecord.eventId,
        status: 'submitted',
        bytes: byteSize,
        code: jobRecord.code,
        email: jobRecord.email,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      mySheetsCacheRef.current.set(jobId, localJob);
      try {
        const mySheetsKey = `booth_my_sheets_${targetBoothId}`;
        const list: string[] = JSON.parse(
          localStorage.getItem(mySheetsKey) || '[]'
        );
        if (!list.includes(jobId)) {
          list.push(jobId);
          localStorage.setItem(mySheetsKey, JSON.stringify(list));
        }
      } catch {}

      if (targetBoothId !== boothId) {
        setBoothId(targetBoothId);
      }
      setActiveJobId(jobId);
      setActiveJob(localJob);
      bumpMySheetsRefresh();

      return jobId;
    },
    [
      boothId,
      booth,
      checkBoothAvailability,
      mySheets,
      setBoothId,
      retryBoothSubscription,
      bumpMySheetsRefresh,
    ]
  );

  const contextValue = useMemo<BoothAuthContextValue>(
    () => ({
      user,
      authLoading,
      authError,
      anonAuthFailed,
      signInWithGoogle,
      signOut,
      clearAuthError,
      boothId,
      setBoothId,
      booth,
      boothOffline: statusFetchedOnce && isBoothOffline(booth),
      boothLoading,
      boothNotFound,
      boothError,
      retryBoothSubscription,
      boothAccess,
      sheetsPerPerson,
      googleSheetsLeft,
      activeJobId,
      activeJob,
      clearActiveJob,
      mySheets,
      mySheetsLoading,
      checkBoothAvailability,
      sendSheetToPrinter,
      verifyBoothCode,
    }),
    [
      user,
      authLoading,
      authError,
      anonAuthFailed,
      signInWithGoogle,
      signOut,
      clearAuthError,
      boothId,
      setBoothId,
      booth,
      statusFetchedOnce,
      boothLoading,
      boothNotFound,
      boothError,
      retryBoothSubscription,
      boothAccess,
      sheetsPerPerson,
      googleSheetsLeft,
      activeJobId,
      activeJob,
      clearActiveJob,
      mySheets,
      mySheetsLoading,
      checkBoothAvailability,
      sendSheetToPrinter,
    ]
  );

  return (
    <BoothAuthContext.Provider value={contextValue}>
      {children}
    </BoothAuthContext.Provider>
  );
}

export function useBoothAuthContext(): BoothAuthContextValue {
  const ctx = useContext(BoothAuthContext);
  if (!ctx) {
    throw new Error(
      'useBoothAuthContext must be used within a BoothAuthProvider'
    );
  }
  return ctx;
}

export function useAuth() {
  const ctx = useBoothAuthContext();
  return {
    user: ctx.user,
    loading: ctx.authLoading,
    authError: ctx.authError,
    anonAuthFailed: ctx.anonAuthFailed,
    signInWithGoogle: ctx.signInWithGoogle,
    signOut: ctx.signOut,
    clearAuthError: ctx.clearAuthError,
  };
}

export function useBooth() {
  const ctx = useBoothAuthContext();
  return {
    boothId: ctx.boothId,
    setBoothId: ctx.setBoothId,
    booth: ctx.booth,
    boothOffline: ctx.boothOffline,
    boothLoading: ctx.boothLoading,
    boothNotFound: ctx.boothNotFound,
    boothError: ctx.boothError,
    retryBoothSubscription: ctx.retryBoothSubscription,
    boothAccess: ctx.boothAccess,
    sheetsPerPerson: ctx.sheetsPerPerson,
    googleSheetsLeft: ctx.googleSheetsLeft,
    activeJobId: ctx.activeJobId,
    activeJob: ctx.activeJob,
    clearActiveJob: ctx.clearActiveJob,
    mySheets: ctx.mySheets,
    mySheetsLoading: ctx.mySheetsLoading,
    checkBoothAvailability: ctx.checkBoothAvailability,
    sendSheetToPrinter: ctx.sendSheetToPrinter,
    verifyBoothCode: ctx.verifyBoothCode,
  };
}
