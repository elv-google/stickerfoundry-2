import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, CircleAlert, Copy, RefreshCw, Shield } from 'lucide-react';
import { AppState } from './types';
import { AppProvider, useAppContext } from './contexts/AppContext';
import {
  BoothAuthProvider,
  getEffectiveBoothMode,
  useAuth,
  useBooth,
} from './contexts/BoothAuthContext';
import { trackMetric } from './services/analytics';
import { AdminScreen } from './components/AdminScreen';
import { ErrorScreen } from './components/ErrorScreen';
import { FooterBadges, GridBackground } from './components/FooterBadges';
import { LoadingScreen } from './components/LoadingScreen';
import { PrintScreen } from './components/PrintScreen';
import { SheetHistoryDrawer } from './components/SheetHistoryDrawer';
import { SuccessScreen } from './components/SuccessScreen';
import { UploadSheetScreen } from './components/UploadSheetScreen';
import { VibeScreen } from './components/VibeScreen';
import { WelcomeScreen } from './components/WelcomeScreen';

function getStepOrder(state: AppState): number {
  if (state === 'WELCOME' || state === 'UPLOAD') return 1;
  if (state === 'LOADING' || state === 'SUCCESS') return 2;
  if (state === 'PRINT') return 3;
  return 2;
}

const pageTransitionVariants = {
  initial: ({ dir, reduce }: { dir: number; reduce: boolean }) =>
    reduce
      ? { opacity: 0 }
      : {
          x: dir > 0 ? 48 : dir < 0 ? -48 : 0,
          y: dir === 0 ? 12 : 0,
          opacity: 0,
        },
  animate: ({ reduce }: { reduce: boolean }) =>
    reduce
      ? { opacity: 1, transition: { duration: 0.15 } }
      : {
          x: 0,
          y: 0,
          opacity: 1,
          transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] as const },
          transitionEnd: { transform: 'none' },
        },
  exit: ({ dir, reduce }: { dir: number; reduce: boolean }) =>
    reduce
      ? { opacity: 0, transition: { duration: 0.12 } }
      : {
          x: dir > 0 ? -36 : dir < 0 ? 36 : 0,
          y: dir === 0 ? -10 : 0,
          opacity: 0,
          transition: { duration: 0.15, ease: [0.4, 0, 1, 1] as const },
        },
};

function ErrorToast() {
  const { errorMessage, setErrorMessage } = useAppContext();
  if (!errorMessage) return null;

  return (
    <div className="fixed top-[max(env(safe-area-inset-top,16px),16px)] inset-x-0 z-[100] flex justify-center px-4 pointer-events-none">
      <div
        role="alert"
        className="toast-box pointer-events-auto flex items-center justify-between gap-4 transition-all duration-250 animate-[toast-enter_0.25s_ease-out]"
      >
        <span className="leading-tight">{errorMessage}</span>
        <button
          onClick={() => setErrorMessage(null)}
          className="text-[#0a0a0a]/70 hover:text-[#0a0a0a] cursor-pointer shrink-0 font-bold px-1"
          aria-label="Close error"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

function StaffAdminButton() {
  const { appState, setAppState, setPreviousAppState } = useAppContext();
  const isStaff =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('staff') === '1';

  if (!isStaff) return null;

  return (
    <div className="fixed top-1/2 right-4 -translate-y-1/2 z-50 flex flex-col items-center gap-4">
      <button
        onClick={() => {
          if (appState !== 'ADMIN') setPreviousAppState(appState);
          setAppState('ADMIN');
        }}
        className="p-3 bg-[#141414] border border-[var(--faint)] hover:border-[#c6ff00] text-[var(--on-surface-variant)] hover:text-[#c6ff00] transition-colors cursor-pointer"
        title="Admin"
      >
        <Shield size={20} />
      </button>
    </div>
  );
}

function AppRouter() {
  const {
    appState,
    setAppState,
    printSheetSource,
    setIsDarkMode,
    resetApp,
  } = useAppContext();
  const { user, loading: authLoading, anonAuthFailed } = useAuth();
  const {
    booth,
    boothId,
    boothLoading,
    boothError,
    retryBoothSubscription,
  } = useBooth();

  const effectiveMode = getEffectiveBoothMode(booth);
  const lastKnownModeRef = useRef(effectiveMode);
  const hadUserRef = useRef(false);

  useEffect(() => {
    if (booth) {
      lastKnownModeRef.current = effectiveMode;
    }
  }, [booth, effectiveMode]);

  useEffect(() => {
    if (!boothLoading) {
      try {
        if (!sessionStorage.getItem('sf_analytics_session')) {
          sessionStorage.setItem('sf_analytics_session', '1');
          trackMetric('session_start', boothId);
          trackMetric(
            window.innerWidth < 640 ? 'device_mobile' : 'device_desktop',
            boothId
          );
        }
      } catch {}
    }
  }, [boothLoading, boothId]);

  const prefersReducedMotion = useReducedMotion();
  const prevStateRef = useRef<AppState>(appState);
  const prevStep = getStepOrder(prevStateRef.current);
  const nextStep = getStepOrder(appState);
  const dir = nextStep > prevStep ? 1 : nextStep < prevStep ? -1 : 0;
  const transitionCustom = { dir, reduce: !!prefersReducedMotion };

  useEffect(() => {
    prevStateRef.current = appState;
  }, [appState]);

  useEffect(() => {
    if (user) {
      hadUserRef.current = true;
    } else if (hadUserRef.current && !authLoading) {
      hadUserRef.current = false;
      resetApp();
    }
  }, [user, authLoading, resetApp]);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    const isDark = savedTheme ? savedTheme === 'dark' : true;
    setIsDarkMode(isDark);
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [setIsDarkMode]);

  useEffect(() => {
    if (boothLoading || appState === 'ADMIN') return;
    if (effectiveMode === 'normal' && booth) {
      if (appState === 'UPLOAD') setAppState('WELCOME');
    } else if (effectiveMode === 'drop') {
      if (
        appState !== 'UPLOAD' &&
        appState !== 'ERROR' &&
        !(appState === 'PRINT' && printSheetSource === 'upload')
      ) {
        setAppState('UPLOAD');
      }
    } else if (effectiveMode === 'vibe' && appState !== 'WELCOME') {
      setAppState('WELCOME');
    }
  }, [
    effectiveMode,
    appState,
    printSheetSource,
    boothLoading,
    setAppState,
    booth,
  ]);

  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleCopyCurrentUrl = () => {
    const href = typeof window !== 'undefined' ? window.location.href : '';
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(href)
        .then(() => {
          setCopiedUrl(true);
          setTimeout(() => setCopiedUrl(false), 2500);
        })
        .catch(() => {
          const el = document.getElementById(
            'anon-copy-link-input'
          ) as HTMLInputElement | null;
          if (el) {
            el.focus();
            el.select();
          }
        });
    } else {
      const el = document.getElementById(
        'anon-copy-link-input'
      ) as HTMLInputElement | null;
      if (el) {
        el.focus();
        el.select();
      }
    }
  };

  if (anonAuthFailed) {
    return (
      <main className="w-full app-min-vh safe-pad bg-[#0a0a0a] text-[#f1f1ec] relative flex flex-col items-center justify-center p-6 text-center select-none font-sans tracking-tight">
        <GridBackground />
        <div className="z-20 w-full max-w-sm dm-panel p-6 border border-[var(--faint)] bg-[#141414] flex flex-col items-center gap-4 text-center">
          <CircleAlert className="w-10 h-10 text-[#ff4d3d]" />
          <h2 className="font-mono text-sm uppercase tracking-wider font-bold text-[#f1f1ec]">
            Browser not supported
          </h2>
          <p className="font-mono text-xs uppercase text-[var(--on-surface-variant)] leading-relaxed">
            Open this page in Chrome or Safari to sign in.
          </p>
          <div className="flex gap-2 w-full">
            <button
              onClick={() => window.location.reload()}
              className="btn-primary flex-1"
            >
              <span className="btn-primary-inner py-2.5 px-3 font-mono text-xs uppercase font-bold">
                Try again
              </span>
            </button>
            <button
              type="button"
              onClick={handleCopyCurrentUrl}
              className="btn-secondary flex-1 !py-2.5 !px-3 font-mono text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedUrl ? (
                <Check size={14} className="text-[#c6ff00]" />
              ) : (
                <Copy size={14} />
              )}
              <span>{copiedUrl ? 'Link Copied!' : 'Copy Link'}</span>
            </button>
          </div>
          <input
            id="anon-copy-link-input"
            type="text"
            readOnly={true}
            value={typeof window !== 'undefined' ? window.location.href : ''}
            onClick={(e) => e.currentTarget.select()}
            className="w-full bg-[#0a0a0a] border border-[var(--faint)] text-[var(--on-surface-variant)] text-xs font-mono p-1.5 rounded-none outline-none select-all"
            title="Click to select full URL"
          />
        </div>
      </main>
    );
  }

  if (boothError) {
    return (
      <main className="w-full app-min-vh safe-pad bg-[#0a0a0a] text-[#f1f1ec] relative flex flex-col items-center justify-center p-6 text-center select-none font-sans tracking-tight">
        <GridBackground />
        <div className="z-20 w-full max-w-sm dm-panel p-6 border border-[#ff4d3d]/50 bg-[#141414] flex flex-col items-center gap-4 text-center">
          <CircleAlert className="w-10 h-10 text-[#ff4d3d]" />
          <p className="font-mono text-xs uppercase text-[#f1f1ec] leading-relaxed">
            We couldn&apos;t reach the booth. Check your connection.
          </p>
          <button
            onClick={() => retryBoothSubscription()}
            className="btn-primary w-full"
          >
            <span className="btn-primary-inner py-2.5 px-4 font-mono text-xs uppercase font-bold flex items-center justify-center gap-2">
              <RefreshCw size={14} className="text-[#0a0a0a]" />
              <span>Retry</span>
            </span>
          </button>
        </div>
      </main>
    );
  }

  if (authLoading || boothLoading) {
    return (
      <main className="w-full app-min-vh safe-pad bg-[#0a0a0a] text-[#f1f1ec] relative flex flex-col items-center justify-center font-sans tracking-tight">
        <GridBackground />
        <div className="z-20 flex flex-col items-center gap-4">
          <RefreshCw className="w-8 h-8 animate-spin text-[#c6ff00]" />
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)]">
            {authLoading
              ? 'Checking authentication...'
              : 'Connecting to booth...'}
          </p>
        </div>
      </main>
    );
  }

  if (appState !== 'ADMIN' && typeof booth?.appletUrl === 'string') {
    try {
      const targetUrl = new URL(booth.appletUrl);
      if (
        targetUrl.protocol === 'https:' &&
        targetUrl.origin !== window.location.origin
      ) {
        return (
          <main className="w-full app-min-vh safe-pad bg-[#0a0a0a] text-[#f1f1ec] relative flex flex-col items-center justify-center p-6 text-center select-none font-sans tracking-tight">
            <GridBackground />
            <div className="z-20 w-full max-w-sm dm-panel p-6 border border-[var(--faint)] bg-[#141414] flex flex-col items-center gap-4 text-center">
              <p className="font-mono text-xs uppercase text-[#f1f1ec] leading-relaxed">
                This booth uses a different app
              </p>
              <button
                type="button"
                onClick={() => {
                  const dest = new URL(booth.appletUrl!);
                  if (boothId) dest.searchParams.set('booth', boothId);
                  window.location.assign(dest.toString());
                }}
                className="btn-primary w-full"
              >
                <span className="btn-primary-inner py-2.5 px-4 font-mono text-xs uppercase font-bold flex items-center justify-center gap-2">
                  <span>Open it</span>
                </span>
              </button>
            </div>
          </main>
        );
      }
    } catch {}
  }

  const renderScreen = () => {
    if (appState === 'ADMIN') return <AdminScreen />;
    const activeMode = booth ? effectiveMode : lastKnownModeRef.current;

    if (activeMode === 'vibe') return <VibeScreen />;
    if (activeMode === 'drop') {
      if (appState === 'ERROR') return <ErrorScreen />;
      if (appState === 'PRINT' && printSheetSource === 'upload') {
        return <PrintScreen />;
      }
      return <UploadSheetScreen />;
    }

    if (appState === 'UPLOAD' || appState === 'WELCOME') {
      return <WelcomeScreen />;
    }
    if (appState === 'LOADING') return <LoadingScreen />;
    if (appState === 'SUCCESS') return <SuccessScreen />;
    if (appState === 'PRINT') return <PrintScreen />;
    if (appState === 'ERROR') return <ErrorScreen />;
    return <WelcomeScreen />;
  };

  return (
    <main className="w-full app-min-vh overflow-y-auto overflow-x-hidden bg-[#0a0a0a] text-[#f1f1ec] relative flex flex-col items-center justify-start font-sans tracking-tight">
      <GridBackground />
      <ErrorToast />
      <StaffAdminButton />
      <FooterBadges variant="fixed" />
      {appState !== 'ADMIN' && effectiveMode !== 'vibe' && (
        <SheetHistoryDrawer />
      )}

      <div className="w-full h-full app-min-vh flex flex-col relative z-20">
        <AnimatePresence mode="wait" custom={transitionCustom}>
          <motion.div
            key={appState}
            custom={transitionCustom}
            variants={pageTransitionVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="w-full h-full app-min-vh flex flex-col relative"
          >
            {!prefersReducedMotion && (
              <motion.div
                key={`sweep-${appState}`}
                initial={{ scaleX: 0, opacity: 0.95 }}
                animate={{
                  scaleX: [0, 1, 1],
                  opacity: [0.95, 0.95, 0],
                }}
                transition={{
                  duration: 0.28,
                  times: [0, 0.6, 1],
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{ transformOrigin: dir < 0 ? '100% 50%' : '0% 50%' }}
                className="pointer-events-none absolute top-0 inset-x-0 h-[2px] bg-[#c6ff00] shadow-[0_0_10px_#c6ff00] z-[90]"
              />
            )}
            {renderScreen()}
          </motion.div>
        </AnimatePresence>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <BoothAuthProvider>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </BoothAuthProvider>
  );
}
