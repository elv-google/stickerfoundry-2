import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Info,
  LogOut,
  RefreshCw,
  RotateCcw,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import {
  formatAuthError,
  useAuth,
  useBooth,
} from '../contexts/BoothAuthContext';
import { trackMetric } from '../services/analytics';
import { BrandWordmark } from './BrandWordmark';

interface HeaderProps {
  currentStep?: 1 | 2 | 3;
  showSteps?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  prevLabel?: string;
  nextLabel?: string;
  nextLoading?: boolean;
}

export function Header({
  currentStep = 1,
  showSteps = true,
  onPrev,
  onNext,
  prevDisabled = false,
  nextDisabled = false,
  prevLabel,
  nextLabel,
  nextLoading = false,
}: HeaderProps) {
  const { resetApp } = useAppContext();
  const { user, signOut, signInWithGoogle, authError } = useAuth();
  const { booth, boothId, boothNotFound } = useBooth();

  const isGoogleBooth = booth?.access === 'google';
  const [showResetDialog, setShowResetDialog] = useState(false);
  const [showSignInInfo, setShowSignInInfo] = useState(false);
  const signInAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        signInAreaRef.current &&
        !signInAreaRef.current.contains(e.target as Node)
      ) {
        setShowSignInInfo(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!showResetDialog) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowResetDialog(false);
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showResetDialog]);

  const stepLabel =
    currentStep === 2 ? 'Generate' : currentStep === 3 ? 'Print' : 'Snap';
  const progressWidth =
    currentStep === 1 ? '33.33%' : currentStep === 2 ? '66.66%' : '100%';

  return (
    <header className="flex flex-col items-center justify-center w-full select-none shrink-0 z-30 pb-2.5 pt-2.5 bg-[#0a0a0a] border-b border-[var(--hair)]">
      <div className="w-full max-w-2xl px-4 md:px-0 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-1.5">
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <BrandWordmark sizeClassName="text-base min-[390px]:text-lg sm:text-xl" />
          {boothNotFound && (
            <div className="flex items-center gap-1.5 px-2 py-0.5 border border-red-500/40 text-red-400 font-mono text-xs uppercase">
              <CircleAlert size={12} className="shrink-0" />
              <span className="truncate">Booth Not Found</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => setShowResetDialog(true)}
            className="btn-icon w-11 h-11 min-w-[44px] min-h-[44px]"
            title="Reset application and start over"
            aria-label="Reset application and start over"
          >
            <RotateCcw size={15} />
          </button>

          {isGoogleBooth &&
            (user && !user.isAnonymous ? (
              <div className="btn-secondary min-h-[44px] h-[44px] !px-2 sm:!px-3 !text-xs flex items-center gap-1.5 cursor-default">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User'}
                    className="w-3.5 h-3.5 object-cover shrink-0"
                  />
                ) : (
                  <UserIcon
                    size={12}
                    className="text-[var(--on-surface-variant)] shrink-0"
                  />
                )}
                <span className="max-w-[70px] sm:max-w-[90px] truncate uppercase">
                  {user.displayName?.split(' ')[0] || 'Guest'}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut();
                    resetApp();
                  }}
                  className="h-full px-1 flex items-center justify-center text-[var(--on-surface-variant)] hover:text-[#c6ff00] transition-colors cursor-pointer -mr-1"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut size={11} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2" ref={signInAreaRef}>
                <button
                  onClick={async () => {
                    try {
                      await signInWithGoogle();
                    } catch (err) {
                      console.warn('Sign in request did not complete:', err);
                    }
                  }}
                  className="btn-secondary min-h-[44px] !px-2 sm:!px-3 !text-xs flex items-center gap-1.5"
                >
                  <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Sign in</span>
                </button>

                {authError && formatAuthError(authError) && (
                  <div
                    role="alert"
                    className="font-mono text-xs uppercase tracking-wider text-[#ff4d3d] flex items-center gap-1.5 px-2.5 py-1.5 bg-[#ff4d3d]/10 border border-[#ff4d3d]/30 max-w-sm text-left leading-tight"
                  >
                    <CircleAlert
                      size={14}
                      className="shrink-0 text-[#ff4d3d]"
                    />
                    <span className="break-words">
                      {formatAuthError(authError)}
                    </span>
                  </div>
                )}

                <div className="relative flex items-center">
                  <button
                    type="button"
                    onClick={() => setShowSignInInfo((v) => !v)}
                    onMouseEnter={() => setShowSignInInfo(true)}
                    onMouseLeave={() => setShowSignInInfo(false)}
                    className="w-11 h-11 flex items-center justify-center text-[var(--on-surface-variant)] hover:text-[#c6ff00] cursor-pointer"
                    title="Sign in info"
                    aria-label="Sign in info"
                  >
                    <Info size={16} />
                  </button>
                  {showSignInInfo && (
                    <div className="absolute right-0 top-full mt-2 z-50 w-64 p-3 bg-[#141414] border border-[var(--faint)] text-[var(--on-surface)] font-mono text-xs uppercase tracking-wider leading-relaxed flex items-start justify-between gap-2">
                      <span>
                        This booth asks you to sign in with Google. It&apos;s
                        how the booth counts your sheets.
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowSignInInfo(false)}
                        aria-label="Close"
                        title="Close"
                        className="w-7 h-7 flex items-center justify-center border border-[var(--faint)] bg-[#0a0a0a] text-[var(--on-surface-variant)] hover:text-[#c6ff00] hover:border-[#c6ff00] transition-colors cursor-pointer shrink-0"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
        </div>
      </div>

      {booth?.name && (
        <div className="w-full max-w-2xl px-4 md:px-0 mb-1.5">
          <span
            className="block w-full font-mono text-xs uppercase tracking-[0.08em] text-[var(--on-surface-variant)] whitespace-normal break-words leading-snug"
            title={`BOOTH · ${booth.name}`}
          >
            BOOTH · {booth.name}
          </span>
        </div>
      )}

      {showSteps && (
        <div className="flex flex-col items-center justify-center w-full max-w-sm px-2 mt-0.5">
          <div
            className={`relative flex items-center justify-center w-full max-w-xs sm:max-w-sm ${
              onPrev || onNext ? 'min-h-[44px] px-12' : ''
            }`}
          >
            {onPrev && (
              <button
                type="button"
                onClick={onPrev}
                disabled={prevDisabled}
                aria-label={prevLabel || 'Previous step'}
                title={prevLabel || 'Previous step'}
                className="absolute left-0 top-1/2 -translate-y-1/2 w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-none border border-[var(--faint)] bg-[#141414] text-[var(--on-surface-variant)] hover:text-[#c6ff00] hover:border-[#c6ff00] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c6ff00] disabled:opacity-30 disabled:pointer-events-none hover:-translate-x-0.5 active:scale-95 transition-all duration-150 cursor-pointer"
              >
                <ChevronLeft size={18} />
              </button>
            )}

            <div className="flex flex-col items-center justify-center w-full max-w-[200px] sm:max-w-xs">
              <div className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)] select-none text-center">
                {stepLabel}
              </div>
              <div className="w-full h-[1px] bg-[var(--faint)] relative mt-1.5 overflow-hidden">
                <div
                  className="h-full bg-[#c6ff00] transition-all duration-300"
                  style={{ width: progressWidth }}
                />
              </div>
            </div>

            {onNext && (
              <button
                type="button"
                onClick={onNext}
                disabled={nextDisabled || nextLoading}
                aria-label={nextLabel || 'Next step'}
                title={nextLabel || 'Next step'}
                className="absolute right-0 top-1/2 -translate-y-1/2 w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-none border border-[var(--faint)] bg-[#141414] text-[var(--on-surface-variant)] hover:text-[#c6ff00] hover:border-[#c6ff00] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c6ff00] disabled:opacity-30 disabled:pointer-events-none hover:translate-x-0.5 active:scale-95 transition-all duration-150 cursor-pointer"
              >
                {nextLoading ? (
                  <RefreshCw size={16} className="animate-spin text-[#c6ff00]" />
                ) : (
                  <ChevronRight size={18} />
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {showResetDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          className="fixed inset-0 z-[100] dm-modal-overlay flex items-center justify-center p-4"
          onClick={() => setShowResetDialog(false)}
        >
          <div
            className="w-full max-w-xs dm-panel bg-[#141414] border border-[var(--faint)] p-5 text-left text-[#f1f1ec] flex flex-col gap-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#ff4d3d]">
                <RotateCcw size={18} className="shrink-0" />
                <h2
                  id="reset-dialog-title"
                  className="font-display text-2xl uppercase text-[#f1f1ec] leading-none"
                >
                  Start over?
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowResetDialog(false)}
                aria-label="Close"
                title="Close"
                className="w-7 h-7 flex items-center justify-center border border-[var(--faint)] bg-[#0a0a0a] text-[var(--on-surface-variant)] hover:text-[#c6ff00] hover:border-[#c6ff00] transition-colors cursor-pointer shrink-0"
              >
                <X size={14} />
              </button>
            </div>
            <p className="font-mono text-xs text-[var(--on-surface-variant)] leading-relaxed">
              This will clear your current photo and stickers and take you back
              to the start.
            </p>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetDialog(false)}
                className="btn-secondary flex-1 !py-2.5 !text-xs font-mono"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  trackMetric('start_over_confirmed', boothId);
                  resetApp();
                  setShowResetDialog(false);
                }}
                className="btn-primary flex-1 !py-2.5 !text-xs font-mono !bg-[#ff4d3d] !text-[#0a0a0a] hover:!bg-[#ff6659]"
              >
                Start over
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
