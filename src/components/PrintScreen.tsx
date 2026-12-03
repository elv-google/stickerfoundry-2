import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Camera,
  CircleAlert,
  CircleCheck,
  Download,
  Printer,
  RefreshCw,
  Send,
  Ticket,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import {
  BOOTH_ID_REGEX,
  getEffectiveBoothMode,
  normalizeSlipCode,
  useAuth,
  useBooth,
} from '../contexts/BoothAuthContext';
import { trackMetric } from '../services/analytics';
import { dbGet } from '../services/firebase';
import {
  computeSheetFingerprint,
  prewarmSheetWebp,
} from '../services/sheetEncoder';
import { downloadImage, scrollFieldIntoView } from '../utils/helpers';
import { FooterBadges } from './FooterBadges';
import { Header } from './Header';
import { PrintJobStatusBanner } from './PrintJobStatusBanner';
import { SlipCodeInput } from './SlipCodeInput';

export function PrintScreen() {
  const {
    printSheetUrl,
    setPrintSheetUrl,
    printSheetSource,
    setPrintSheetSource,
    setUploadedSheetData,
    previousAppState,
    stickerHistory,
    finalStickerUrls,
    setAppState,
    userName,
    setUserName,
    retakePhoto,
    slipCode,
    setSlipCode,
    codeError,
    setCodeError,
  } = useAppContext();

  const { user, signInWithGoogle } = useAuth();
  const {
    boothId,
    setBoothId,
    booth,
    boothOffline,
    boothAccess,
    sheetsPerPerson,
    googleSheetsLeft,
    boothLoading,
    boothNotFound,
    activeJob,
    activeJobId,
    clearActiveJob,
    checkBoothAvailability,
    sendSheetToPrinter,
  } = useBooth();

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const statusBannerRef = useRef<HTMLDivElement>(null);

  const [boothIdDraft, setBoothIdDraft] = useState(boothId || '');
  const [boothInputError, setBoothInputError] = useState<string | null>(null);
  const [isEditingBooth, setIsEditingBooth] = useState(false);

  useEffect(() => {
    if (!isEditingBooth) {
      setBoothIdDraft(boothId || '');
    }
  }, [boothId, isEditingBooth]);

  const [isSending, setIsSending] = useState(false);
  const [isSendingLong, setIsSendingLong] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [isSavingPng, setIsSavingPng] = useState(false);
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [sheetFingerprint, setSheetFingerprint] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!printSheetUrl) {
      setSheetFingerprint('');
      return;
    }
    computeSheetFingerprint(printSheetUrl).then((fp) => {
      if (!cancelled) {
        setSheetFingerprint(fp);
        prewarmSheetWebp(fp, printSheetUrl);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [printSheetUrl]);

  const [lastSentFingerprint, setLastSentFingerprint] = useState<string | null>(
    () => {
      if (!boothId || typeof window === 'undefined') return null;
      try {
        return localStorage.getItem(`booth_sent_sheet_${boothId}`);
      } catch {
        return null;
      }
    }
  );

  useEffect(() => {
    if (!boothId || typeof window === 'undefined') {
      setLastSentFingerprint(null);
      return;
    }
    try {
      setLastSentFingerprint(
        localStorage.getItem(`booth_sent_sheet_${boothId}`)
      );
    } catch {
      setLastSentFingerprint(null);
    }
  }, [boothId, activeJobId]);

  const alreadySentThisSheet = !!(
    printSheetUrl &&
    sheetFingerprint &&
    lastSentFingerprint === sheetFingerprint &&
    !(
      activeJob &&
      (activeJob.status === 'rejected' || activeJob.status === 'cancelled')
    )
  );

  useEffect(() => {
    if (!isSending) {
      setIsSendingLong(false);
      return;
    }
    const t = setTimeout(() => setIsSendingLong(true), 45000);
    return () => clearTimeout(t);
  }, [isSending]);

  useEffect(() => {
    if (isSending || activeJob?.status || sendError) {
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      statusBannerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [
    isSending,
    activeJob?.id,
    activeJob?.status,
    activeJob?.message,
    sendError,
  ]);

  const isSignedInWithGoogle = !!(user && !user.isAnonymous && user.email);
  const normalizedCode = normalizeSlipCode(slipCode);
  const hasForbiddenSlipChars = /[O0I1L]/.test(normalizedCode);
  const isSlipValid =
    normalizedCode.length === 8 &&
    /^[A-Z0-9]{8}$/.test(normalizedCode) &&
    !hasForbiddenSlipChars;

  const exhaustedGoogleQuota =
    boothAccess === 'google' &&
    sheetsPerPerson > 0 &&
    googleSheetsLeft !== null &&
    googleSheetsLeft <= 0;

  const hasNonTerminalOrPrintedJob =
    !!activeJob &&
    activeJob.status !== 'rejected' &&
    activeJob.status !== 'cancelled';

  const hideUploadPreviewAfterSend =
    printSheetSource === 'upload' && hasNonTerminalOrPrintedJob;
  const isUploadCodesSummary =
    printSheetSource === 'upload' && boothAccess === 'codes';
  const hasStickers =
    stickerHistory.length > 0 || finalStickerUrls.length > 0;

  const isJobInProgress = !!(
    activeJob &&
    (activeJob.status === 'submitted' ||
      activeJob.status === 'claimed' ||
      activeJob.status === 'queued' ||
      activeJob.status === 'printing' ||
      activeJob.status === 'needs_attention')
  );

  const handleGoBack = () => {
    setAppState(
      printSheetSource === 'upload' || previousAppState === 'UPLOAD'
        ? 'UPLOAD'
        : hasStickers
        ? 'SUCCESS'
        : 'WELCOME'
    );
  };

  const handleStartOverAfterPrint = () => {
    clearActiveJob();
    setSendError(null);
    setNameError(null);
    setSlipCode('');
    setCodeError(null);
    if (printSheetSource === 'upload') {
      setPrintSheetUrl('');
      setPrintSheetSource(null);
      setUploadedSheetData(null);
      setAppState('UPLOAD');
    } else {
      setAppState(hasStickers ? 'SUCCESS' : 'WELCOME');
    }
  };

  const handleSlipEnter = () => {
    if (hasNonTerminalOrPrintedJob) return;
    if (!userName.trim()) {
      setNameError('Please enter your name before sending to the printer.');
      document.getElementById('print-guest-name')?.focus();
      return;
    }
    if (codeError) {
      document.getElementById('slip-code-input')?.focus();
      return;
    }
    if (!printSheetUrl) {
      setCodeError('Choose your sticker sheet first.');
      return;
    }
    if (!isSlipValid) {
      setCodeError('Please enter the 8-character code from your slip.');
      document.getElementById('slip-code-input')?.focus();
      return;
    }
    if (!isSending && !isJobInProgress && !alreadySentThisSheet) {
      handleSendToPrinter();
    }
  };

  const handleSendToPrinter = async () => {
    if (
      !printSheetUrl ||
      isSending ||
      isJobInProgress ||
      alreadySentThisSheet
    ) {
      return;
    }

    setSendError(null);
    setCodeError(null);

    const targetBooth = (boothId || '').trim();
    if (!targetBooth) {
      setSendError('Please enter a booth ID to print.');
      return;
    }

    const cleanName = userName.trim();
    if (!cleanName) {
      setNameError('Please enter your name before sending to the printer.');
      const el = document.getElementById('print-guest-name');
      if (el) {
        el.focus();
        scrollFieldIntoView(el);
      }
      return;
    }
    setNameError(null);

    if (boothAccess === 'google') {
      if (!isSignedInWithGoogle) {
        setSendError('Sign in with Google to print at this booth.');
        return;
      }
      if (exhaustedGoogleQuota) {
        setSendError(
          `You've used all ${sheetsPerPerson} sheets this booth allows per person.`
        );
        return;
      }
    } else if (boothAccess === 'codes') {
      if (hasForbiddenSlipChars) {
        setCodeError(
          'Code contains invalid characters (O, 0, I, 1, and L are never used). Check your slip.'
        );
        document.getElementById('slip-code-input')?.focus();
        return;
      }
      if (!isSlipValid) {
        setCodeError('Please enter the 8-character code from your slip.');
        document.getElementById('slip-code-input')?.focus();
        return;
      }
    }

    if (
      activeJob &&
      (activeJob.status === 'rejected' || activeJob.status === 'cancelled')
    ) {
      clearActiveJob();
    }

    setIsSending(true);
    setIsSendingLong(false);
    setSendError(null);

    const slowSendTimer = setTimeout(() => setIsSendingLong(true), 6000);

    try {
      if (boothAccess === 'codes') {
        try {
          const codeData = await dbGet<{ used?: boolean; unlimited?: boolean }>(
            `codes/${targetBooth}/${normalizedCode}`
          );
          if (codeData === null) {
            const msg = 'This code is not valid. Check the slip you were given.';
            setCodeError(msg);
            setSendError(msg);
            setIsSending(false);
            return;
          }
          if (codeData?.used === true && codeData?.unlimited !== true) {
            const msg = 'This code has already been used.';
            setCodeError(msg);
            setSendError(msg);
            setIsSending(false);
            return;
          }
        } catch (err) {
          console.warn('Pre-check code error, letting send decide:', err);
        }
      }

      const fp =
        sheetFingerprint || (await computeSheetFingerprint(printSheetUrl));
      let resumedJobId: string | undefined;
      try {
        const pendingRaw = localStorage.getItem(
          `booth_pending_job_${targetBooth}`
        );
        if (pendingRaw) {
          const pending = JSON.parse(pendingRaw);
          if (pending?.fp === fp && pending?.jobId) {
            resumedJobId = pending.jobId;
          }
        }
      } catch (err) {
        console.warn('Could not read pending job:', err);
      }

      await sendSheetToPrinter(
        printSheetUrl,
        cleanName.slice(0, 60),
        targetBooth,
        boothAccess === 'codes' ? normalizedCode : undefined,
        {
          source: printSheetSource === 'upload' ? 'upload' : 'generated',
          jobId: resumedJobId,
          fp,
        }
      );

      setLastSentFingerprint(fp);
      try {
        localStorage.setItem(`booth_sent_sheet_${targetBooth}`, fp);
      } catch (err) {
        console.warn('Could not record sent sheet fingerprint:', err);
      }
    } catch (err: any) {
      console.error('Failed to send sheet:', err);
      const msg =
        err?.code === 'send-timeout' || err?.message?.includes('Still sending')
          ? 'Still sending — check your connection, then try again.'
          : err?.message || 'Failed to send sheet to printer.';
      setSendError(msg);
    } finally {
      clearTimeout(slowSendTimer);
      setIsSending(false);
      setIsSendingLong(false);
    }
  };

  const handleConnectBooth = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = boothIdDraft.trim().toLowerCase();
    if (!cleaned) {
      setBoothInputError('Please enter a booth ID to connect.');
      return;
    }
    if (!BOOTH_ID_REGEX.test(cleaned)) {
      setBoothInputError('Invalid booth ID format. Example: booth-name');
      return;
    }
    setBoothInputError(null);
    setSendError(null);
    setIsEditingBooth(false);
    setBoothId(cleaned);
  };

  const handleGoogleSignIn = async () => {
    setSendError(null);
    setIsSigningInGoogle(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      console.error('Google sign-in failed:', err);
      setSendError(err?.message || 'Sign-in failed. Please try again.');
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleDownloadSheet = async () => {
    if (!printSheetUrl) return;
    setIsSavingPng(true);
    try {
      await downloadImage(printSheetUrl, 'sticker-sheet.png');
      trackMetric('sheet_downloaded_png', boothId);
    } catch (err) {
      console.error('Download failed:', err);
    } finally {
      setIsSavingPng(false);
    }
  };

  const boothUnavailableReason = booth ? checkBoothAvailability(booth) : null;
  const showBanner = !!(isSending || activeJob || sendError);

  return (
    <motion.div
      key="print-screen"
      className="w-full app-vh safe-pad flex flex-col items-center relative overflow-hidden"
    >
      <div
        ref={scrollContainerRef}
        className="flex flex-col w-full items-center flex-1 overflow-y-auto overflow-x-hidden pb-6 sm:pb-[calc(env(safe-area-inset-bottom,0px)+72px)]"
      >
        <div className="sticky top-0 w-full z-50 flex flex-col bg-[#0a0a0a]">
          <Header
            currentStep={3}
            showSteps={
              !(
                printSheetSource === 'upload' &&
                getEffectiveBoothMode(booth) === 'drop'
              )
            }
            onPrev={isSending || isJobInProgress ? undefined : handleGoBack}
            prevLabel={
              printSheetSource === 'upload'
                ? 'Different file'
                : hasStickers
                ? 'Back to stickers'
                : 'Back to camera'
            }
          />
        </div>

        <div className="w-full max-w-5xl px-4 mt-4 sm:mt-6 flex flex-col items-center gap-5">
          <div
            ref={statusBannerRef}
            className={`w-full max-w-4xl ${showBanner ? 'block' : 'hidden'}`}
          >
            <PrintJobStatusBanner
              job={activeJob}
              isSending={isSending}
              isSendingLong={isSendingLong}
              errorMessage={sendError}
              boothName={booth?.name || boothId || undefined}
              guestName={userName.trim() || undefined}
              onDismiss={() => clearActiveJob()}
              onDismissError={() => setSendError(null)}
              onRetry={() => handleSendToPrinter()}
            />
          </div>

          <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-5 md:gap-6 items-start">
            {!hideUploadPreviewAfterSend && (
              <div className="w-full md:col-span-5 flex flex-col items-center gap-2">
                {printSheetUrl ? (
                  <div className="relative group w-full flex flex-col items-center">
                    <div className="w-full flex items-center justify-between px-1 mb-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--on-surface-variant)]">
                        Sheet Preview
                      </span>
                      {userName.trim() && (
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#c6ff00] truncate max-w-[180px]">
                          For: {userName.trim()}
                        </span>
                      )}
                    </div>
                    <img
                      src={printSheetUrl}
                      alt="Print Sheet"
                      className={`w-full max-w-xs md:max-w-full ${
                        showBanner
                          ? 'max-h-[22vh] sm:max-h-[28vh] md:max-h-[52vh]'
                          : 'max-h-[30vh] sm:max-h-[38vh] md:max-h-[54vh]'
                      } object-contain rounded-none border border-[var(--faint)] shadow-none transition-all ${
                        printSheetSource === 'upload'
                          ? 'checkerboard'
                          : 'bg-[#0a0a0a]'
                      }`}
                      style={
                        printSheetSource === 'upload'
                          ? {
                              backgroundImage:
                                'conic-gradient(#161616 90deg, #0a0a0a 90deg 180deg, #161616 180deg 270deg, #0a0a0a 270deg)',
                              backgroundSize: '16px 16px',
                            }
                          : undefined
                      }
                    />
                  </div>
                ) : (
                  <div className="w-full font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] py-12 text-center border border-[var(--faint)] bg-[#141414]">
                    No print sheet generated.
                  </div>
                )}

                {booth &&
                  boothAccess === 'google' &&
                  sheetsPerPerson > 0 &&
                  isSignedInWithGoogle &&
                  googleSheetsLeft !== null &&
                  googleSheetsLeft > 0 && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)]">
                      <Printer size={13} className="text-[#c6ff00]" />
                      <span>
                        <strong className="text-[#c6ff00]">
                          {googleSheetsLeft} of {sheetsPerPerson}
                        </strong>{' '}
                        sheets left
                      </span>
                    </div>
                  )}
              </div>
            )}

            <div
              className={`flex flex-col gap-3.5 w-full ${
                hideUploadPreviewAfterSend
                  ? 'md:col-span-12 max-w-md mx-auto'
                  : 'md:col-span-7'
              }`}
            >
              {boothId && !boothNotFound && !isEditingBooth && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#141414] border border-[var(--faint)] font-mono text-xs uppercase">
                  <span className="text-[var(--on-surface-variant)] min-w-0 flex-1 whitespace-normal break-words leading-snug text-left">
                    Connected Booth:{' '}
                    <strong className="text-[#c6ff00]">
                      {booth?.name || boothId}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBoothIdDraft(boothId);
                      setIsEditingBooth(true);
                      setBoothInputError(null);
                    }}
                    disabled={isSending}
                    className="inline-flex items-center min-h-[36px] px-2.5 shrink-0 text-xs text-[#c6ff00] hover:underline cursor-pointer font-bold disabled:opacity-40"
                  >
                    Change Booth
                  </button>
                </div>
              )}

              {!boothId || isEditingBooth ? (
                <form
                  onSubmit={handleConnectBooth}
                  className="w-full dm-panel p-4 bg-[#141414] border border-[var(--faint)] flex flex-col gap-2.5 text-left"
                >
                  <label className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)]">
                    Connect to a Booth Printer
                  </label>
                  <div className="flex items-stretch w-full gap-2">
                    <input
                      type="text"
                      value={boothIdDraft}
                      onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
                      onChange={(e) => {
                        setBoothIdDraft(e.target.value);
                        if (boothInputError) setBoothInputError(null);
                      }}
                      placeholder="Enter Booth ID (e.g. gurgaon)"
                      className="flex-1 min-w-0 h-11 px-3.5 bg-black/60 border border-[var(--faint)] focus:border-[#c6ff00] text-[#f1f1ec] placeholder:text-[var(--on-surface-variant)] font-mono text-xs uppercase outline-none transition-colors"
                    />
                    <button
                      type="submit"
                      disabled={!boothIdDraft.trim() || isSending}
                      className="btn-primary shrink-0 whitespace-nowrap h-11 !py-0 !px-4 !text-xs font-mono inline-flex items-center justify-center gap-2"
                    >
                      <span>Connect</span>
                    </button>
                    {boothId && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingBooth(false);
                          setBoothIdDraft(boothId || '');
                          setBoothInputError(null);
                        }}
                        className="btn-secondary shrink-0 whitespace-nowrap h-11 !py-0 !px-3 !text-xs font-mono"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                  {boothInputError && (
                    <p
                      role="alert"
                      className="font-mono text-xs uppercase tracking-wider text-[#ff4d3d] flex items-center gap-1.5 pt-0.5 text-left whitespace-normal break-words"
                    >
                      <CircleAlert
                        size={13}
                        className="shrink-0 text-[#ff4d3d]"
                      />
                      <span>{boothInputError}</span>
                    </p>
                  )}
                </form>
              ) : boothLoading ? (
                <div className="w-full min-h-[48px] py-3 px-6 rounded-none text-xs font-mono uppercase tracking-wider flex items-center justify-center gap-2.5 bg-[#141414] border border-[var(--faint)] text-[#f1f1ec]/80">
                  <RefreshCw
                    size={16}
                    className="animate-spin text-[#c6ff00]"
                  />
                  <span>Connecting to booth…</span>
                </div>
              ) : boothNotFound ? (
                <div className="flex flex-col gap-2.5 w-full">
                  <div
                    role="alert"
                    className="w-full p-3.5 rounded-none bg-[#ff4d3d]/10 border border-[#ff4d3d]/50 text-[#ff4d3d] text-xs font-mono uppercase flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0 text-left">
                      <CircleAlert
                        size={16}
                        className="shrink-0 text-[#ff4d3d]"
                      />
                      <span className="whitespace-normal break-words">
                        Booth &quot;{boothId}&quot; was not found. Check the ID
                        at the booth.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBoothIdDraft(boothId || '');
                        setIsEditingBooth(true);
                        setBoothInputError(null);
                      }}
                      className="text-xs font-mono uppercase underline text-[#f1f1ec] hover:text-[#c6ff00] cursor-pointer shrink-0 font-bold"
                    >
                      Change ID
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {boothOffline && (
                    <div className="w-full px-3.5 py-2.5 rounded-none border text-xs text-left flex items-start gap-2.5 bg-[#141414] border-amber-400/40 text-[#f1f1ec]/90 font-mono uppercase">
                      <CircleAlert
                        size={15}
                        className="shrink-0 text-amber-400 mt-0.5"
                      />
                      <span>
                        The booth&apos;s printer is offline right now. Your
                        sheet will wait in line and print when it&apos;s back.
                      </span>
                    </div>
                  )}

                  {!hasNonTerminalOrPrintedJob &&
                    !boothUnavailableReason &&
                    !(
                      boothAccess === 'google' &&
                      (!isSignedInWithGoogle || exhaustedGoogleQuota)
                    ) && (
                      <div
                        className={`w-full dm-panel rounded-none border ${
                          nameError
                            ? 'border-[#ff4d3d] bg-[#ff4d3d]/5'
                            : 'border-[var(--faint)] bg-[#141414]'
                        } p-3.5 flex flex-col gap-2 text-left shadow-none transition-colors`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="print-guest-name"
                            className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)] flex items-center gap-1.5"
                          >
                            <UserIcon size={14} className="text-[#c6ff00]" />
                            <span>
                              Your name{' '}
                              <span className="text-[#c6ff00]">*</span>
                            </span>
                          </label>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--on-surface-variant)]">
                            Required to print
                          </span>
                        </div>

                        <div className="relative w-full">
                          <input
                            id="print-guest-name"
                            name="print-guest-name"
                            type="text"
                            required={true}
                            aria-required="true"
                            maxLength={30}
                            value={userName}
                            placeholder="What should we call you?"
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="words"
                            spellCheck={false}
                            inputMode="text"
                            enterKeyHint={
                              boothAccess === 'codes' && !isSlipValid
                                ? 'next'
                                : 'send'
                            }
                            aria-invalid={nameError ? 'true' : 'false'}
                            aria-describedby={
                              nameError ? 'print-guest-name-error' : undefined
                            }
                            onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
                            onChange={(e) => {
                              setUserName(e.target.value);
                              if (e.target.value.trim()) setNameError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (boothAccess === 'codes' && !isSlipValid) {
                                  document
                                    .getElementById('slip-code-input')
                                    ?.focus();
                                } else {
                                  handleSendToPrinter();
                                }
                              }
                            }}
                            className={`w-full bg-black/50 border ${
                              nameError
                                ? 'border-[#ff4d3d] focus:border-[#ff4d3d]'
                                : 'border-[var(--faint)] focus:border-[#c6ff00]'
                            } px-3 py-2 ${
                              userName ? 'pr-9' : ''
                            } text-[#f1f1ec] placeholder:text-[var(--on-surface-variant)] font-display text-base sm:text-lg uppercase tracking-wider text-left transition-colors outline-none`}
                          />
                          {userName && (
                            <button
                              type="button"
                              onClick={() => {
                                setUserName('');
                                document
                                  .getElementById('print-guest-name')
                                  ?.focus();
                              }}
                              aria-label="Clear name"
                              title="Clear name"
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--on-surface-variant)] hover:text-[#f1f1ec] cursor-pointer"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>

                        {nameError && (
                          <p
                            id="print-guest-name-error"
                            role="alert"
                            className="font-mono text-xs uppercase tracking-wider text-[#ff4d3d] flex items-center gap-1.5 pt-0.5 font-bold whitespace-normal break-words text-left"
                          >
                            <CircleAlert
                              size={13}
                              className="shrink-0 text-[#ff4d3d]"
                            />
                            <span>{nameError}</span>
                          </p>
                        )}
                      </div>
                    )}

                  {boothUnavailableReason ? (
                    <div className="flex flex-col gap-2.5 w-full">
                      <div
                        role="alert"
                        className="p-3.5 rounded-none border text-xs text-left flex items-start gap-2.5 bg-[#141414] border-[#c6ff00]/60 text-[#c6ff00] font-mono uppercase"
                      >
                        <CircleAlert
                          size={16}
                          className="shrink-0 text-[#c6ff00] mt-0.5"
                        />
                        <div className="flex-1">
                          <div className="font-bold text-[#f1f1ec] mb-0.5">
                            Booth Currently Unavailable
                          </div>
                          <div className="leading-relaxed">
                            {boothUnavailableReason}
                          </div>
                        </div>
                      </div>
                      <button
                        disabled={true}
                        className="btn-primary w-full opacity-40 cursor-not-allowed"
                      >
                        <span className="btn-primary-inner min-h-[48px] py-3 px-5 text-lg font-display uppercase tracking-wider gap-2.5">
                          <Printer size={18} className="shrink-0" />
                          <span>Print Stickers</span>
                        </span>
                      </button>
                    </div>
                  ) : boothAccess === 'google' && !isSignedInWithGoogle ? (
                    <div className="flex flex-col gap-2.5 w-full">
                      <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        disabled={isSigningInGoogle}
                        className="btn-primary w-full !text-sm font-mono uppercase"
                      >
                        {isSigningInGoogle ? (
                          <>
                            <RefreshCw
                              size={16}
                              className="animate-spin text-[#0a0a0a] shrink-0"
                            />
                            <span>Signing in with Google...</span>
                          </>
                        ) : (
                          <>
                            <svg
                              className="w-4 h-4 shrink-0"
                              viewBox="0 0 24 24"
                            >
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
                            <span>Sign in with Google to print</span>
                          </>
                        )}
                      </button>
                      <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] text-center whitespace-normal break-words">
                        This booth requires signing in with Google to print.
                      </p>
                    </div>
                  ) : boothAccess === 'google' && exhaustedGoogleQuota ? (
                    <div className="w-full py-4 px-4 sm:px-6 rounded-none bg-[#141414] border border-[var(--faint)] text-center flex flex-col items-center justify-center gap-2">
                      <div className="flex items-center justify-center gap-2 font-mono text-xs uppercase tracking-wider font-bold text-[#c6ff00]">
                        <CircleAlert size={16} className="shrink-0" />
                        <span>
                          You&apos;ve used all {sheetsPerPerson} sheets this
                          booth allows per person.
                        </span>
                      </div>
                      <p className="font-mono text-xs uppercase text-[var(--on-surface-variant)] leading-normal whitespace-normal break-words">
                        You can keep generating sticker sheets and download them
                        to your device.
                      </p>
                    </div>
                  ) : boothAccess === 'open' || boothAccess === 'google' ? (
                    <div className="flex flex-col gap-3 w-full">
                      {hasNonTerminalOrPrintedJob ? (
                        <button
                          type="button"
                          onClick={handleStartOverAfterPrint}
                          disabled={isSending}
                          className="btn-secondary w-full"
                        >
                          <span className="min-h-[48px] py-3 px-5 text-lg font-display uppercase tracking-wider flex items-center justify-center gap-2.5">
                            <RefreshCw size={16} className="shrink-0" />
                            <span>Start over</span>
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSendToPrinter()}
                          disabled={
                            !printSheetUrl ||
                            isSending ||
                            isJobInProgress ||
                            alreadySentThisSheet
                          }
                          className="btn-primary w-full"
                        >
                          <span className="btn-primary-inner min-h-[48px] py-3 px-5 text-lg font-display uppercase tracking-wider gap-2.5">
                            {isSending ? (
                              <>
                                <RefreshCw
                                  size={16}
                                  className="animate-spin text-[#0a0a0a] shrink-0"
                                />
                                <span>
                                  {isSendingLong
                                    ? 'Still sending...'
                                    : 'Sending to Printer...'}
                                </span>
                              </>
                            ) : alreadySentThisSheet ? (
                              <>
                                <CircleCheck size={16} className="shrink-0" />
                                <span>Sheet Sent to Booth</span>
                              </>
                            ) : (
                              <>
                                <Send size={16} className="shrink-0" />
                                <span>
                                  {boothAccess === 'google'
                                    ? 'Send Print'
                                    : 'Send to Printer'}
                                </span>
                              </>
                            )}
                          </span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3 w-full">
                      {isUploadCodesSummary ? (
                        <div className="w-full flex flex-col gap-2">
                          <div className="w-full flex items-center justify-between gap-2 p-3 bg-[#141414] border border-[var(--faint)]">
                            <div className="min-w-0 text-left">
                              <div className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)]">
                                Code from your slip
                              </div>
                              <div className="font-mono text-xl tracking-[0.2em] font-bold text-[#f1f1ec]">
                                {slipCode || '—'}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setAppState('UPLOAD')}
                              aria-label="Edit the code from your slip"
                              className="inline-flex items-center min-h-[44px] px-3 shrink-0 text-xs font-bold text-[#c6ff00] hover:underline cursor-pointer"
                            >
                              Edit code
                            </button>
                          </div>
                          {codeError && (
                            <p
                              role="alert"
                              className="font-mono text-xs uppercase tracking-wider text-[#ff4d3d] flex items-center gap-1.5 pt-0.5 whitespace-normal break-words text-left font-bold"
                            >
                              <CircleAlert
                                size={13}
                                className="shrink-0 text-[#ff4d3d]"
                              />
                              <span>{codeError}</span>
                            </p>
                          )}
                        </div>
                      ) : hasNonTerminalOrPrintedJob ? null : (
                        <div className="w-full dm-panel rounded-none border border-[var(--faint)] bg-[#141414] p-3.5 flex flex-col gap-2.5 text-left shadow-none">
                          <label
                            htmlFor="slip-code-input"
                            className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)] flex items-center gap-1.5"
                          >
                            <Ticket size={14} className="text-[#c6ff00]" />
                            <span>
                              Enter the code from your slip{' '}
                              <span className="text-[#c6ff00]">*</span>
                            </span>
                          </label>
                          <SlipCodeInput
                            onEnter={handleSlipEnter}
                            onChange={() => setSendError(null)}
                          />
                        </div>
                      )}

                      {hasNonTerminalOrPrintedJob ? (
                        <button
                          type="button"
                          onClick={handleStartOverAfterPrint}
                          disabled={isSending}
                          className="btn-secondary w-full"
                        >
                          <span className="min-h-[48px] py-3 px-5 text-lg font-display uppercase tracking-wider flex items-center justify-center gap-2.5">
                            <RefreshCw size={16} className="shrink-0" />
                            <span>Start over</span>
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSendToPrinter()}
                          disabled={
                            !printSheetUrl ||
                            isSending ||
                            isJobInProgress ||
                            alreadySentThisSheet
                          }
                          className="btn-primary w-full"
                        >
                          <span className="btn-primary-inner min-h-[48px] py-3 px-5 text-lg font-display uppercase tracking-wider gap-2.5">
                            {isSending ? (
                              <>
                                <RefreshCw
                                  size={16}
                                  className="animate-spin text-[#0a0a0a] shrink-0"
                                />
                                <span>
                                  {isSendingLong
                                    ? 'Still sending...'
                                    : 'Sending to Printer...'}
                                </span>
                              </>
                            ) : alreadySentThisSheet ? (
                              <>
                                <CircleCheck size={16} className="shrink-0" />
                                <span>Sheet Sent to Booth</span>
                              </>
                            ) : (
                              <>
                                <Printer size={16} className="shrink-0" />
                                <span>Print Stickers</span>
                              </>
                            )}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              {alreadySentThisSheet && !activeJob && !isSending && (
                <div className="w-full p-3 bg-[#141414] border border-[#c6ff00]/40 font-mono text-xs uppercase text-left flex items-center justify-between gap-2">
                  <span className="text-[var(--on-surface-variant)]">
                    This sheet was already sent to this booth.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setLastSentFingerprint(null);
                      if (boothId) {
                        try {
                          localStorage.removeItem(`booth_sent_sheet_${boothId}`);
                        } catch {}
                      }
                    }}
                    className="text-xs font-bold text-[#c6ff00] hover:underline shrink-0 cursor-pointer"
                  >
                    Send again
                  </button>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 w-full pt-1">
                {printSheetSource !== 'upload' && (
                  <button
                    type="button"
                    onClick={handleDownloadSheet}
                    disabled={!printSheetUrl || isSavingPng}
                    className="btn-secondary flex-1 min-h-[44px]"
                  >
                    <Download size={14} className="mr-2 shrink-0" />
                    <span>{isSavingPng ? 'Saving...' : 'Download PNG'}</span>
                  </button>
                )}

                {!hideUploadPreviewAfterSend && (
                  <button
                    type="button"
                    onClick={handleGoBack}
                    disabled={isSending}
                    className="btn-secondary flex-1 min-h-[44px]"
                  >
                    <ArrowLeft size={14} className="mr-2 shrink-0" />
                    <span className="whitespace-nowrap">
                      {printSheetSource === 'upload'
                        ? 'Different file'
                        : hasStickers
                        ? 'Back to stickers'
                        : 'Back to camera'}
                    </span>
                  </button>
                )}
              </div>

              {!(
                printSheetSource === 'upload' &&
                getEffectiveBoothMode(booth) === 'drop'
              ) && (
                <button
                  type="button"
                  onClick={retakePhoto}
                  disabled={isSending}
                  className="btn-secondary w-full min-h-[44px]"
                >
                  <Camera size={14} className="mr-2 shrink-0" />
                  <span>Retake photo</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <FooterBadges variant="inline" />
      </div>
    </motion.div>
  );
}
