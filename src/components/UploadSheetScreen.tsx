import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  CircleAlert,
  CloudUpload,
  RefreshCw,
} from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import {
  BOOTH_ID_REGEX,
  getEffectiveBoothMode,
  normalizeSlipCode,
  useBooth,
} from '../contexts/BoothAuthContext';
import { trackMetric } from '../services/analytics';
import { checkUploadedSheet } from '../services/imageProcessing';
import { scrollFieldIntoView } from '../utils/helpers';
import { FooterBadges } from './FooterBadges';
import { Header } from './Header';
import { PrintJobStatusBanner } from './PrintJobStatusBanner';
import { SlipCodeInput } from './SlipCodeInput';

export function UploadSheetScreen() {
  const {
    setAppState,
    setPreviousAppState,
    setPrintSheetUrl,
    setPrintSheetSource,
    uploadedSheetData,
    setUploadedSheetData,
    userName,
    setUserName,
    slipCode,
    codeError,
    setCodeError,
  } = useAppContext();

  const {
    boothId,
    setBoothId,
    booth,
    boothLoading,
    boothNotFound,
    activeJob,
    clearActiveJob,
    boothAccess,
  } = useBooth();

  const isDropMode = getEffectiveBoothMode(booth) === 'drop';

  useEffect(() => {
    if (booth && !isDropMode) {
      setAppState('WELCOME');
    }
  }, [booth, isDropMode, setAppState]);

  const [boothIdDraft, setBoothIdDraft] = useState(boothId || '');
  const [boothInputError, setBoothInputError] = useState<string | null>(null);
  const [isEditingBooth, setIsEditingBooth] = useState(false);

  useEffect(() => {
    if (!isEditingBooth) {
      setBoothIdDraft(boothId || '');
    }
  }, [boothId, isEditingBooth]);

  const [fileError, setFileError] = useState<string | null>(null);
  const [isCheckingFile, setIsCheckingFile] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [hasFinePointer, setHasFinePointer] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setHasFinePointer(window.matchMedia('(pointer: fine)').matches);
    }
  }, []);

  useEffect(() => {
    const preventDrag = (e: DragEvent) => e.preventDefault();
    const preventDrop = (e: DragEvent) => e.preventDefault();
    window.addEventListener('dragover', preventDrag);
    window.addEventListener('drop', preventDrop);
    return () => {
      window.removeEventListener('dragover', preventDrag);
      window.removeEventListener('drop', preventDrop);
    };
  }, []);

  if (booth && getEffectiveBoothMode(booth) !== 'drop') {
    return null;
  }

  const processFile = async (file: File) => {
    setIsCheckingFile(true);
    setFileError(null);
    try {
      const check = await checkUploadedSheet(file);
      if (!check.ok) {
        setFileError(check.message);
        setUploadedSheetData(null);
      } else {
        setUploadedSheetData({
          dataUrl: check.dataUrl,
          width: check.width,
          height: check.height,
          exactSize: check.exactSize,
        });
        trackMetric('drop_sheet_uploaded', boothId);
      }
    } catch {
      setFileError("We couldn't open this image.");
      setUploadedSheetData(null);
    } finally {
      setIsCheckingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const onFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const onDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleProceedToPrint = () => {
    if (!uploadedSheetData) {
      setFileError('Choose your sticker sheet first.');
      return;
    }
    if (boothAccess === 'codes') {
      if (codeError) {
        document.getElementById('slip-code-input')?.focus();
        return;
      }
      const norm = normalizeSlipCode(slipCode);
      if (
        !(
          norm.length === 8 &&
          /^[A-Z0-9]{8}$/.test(norm) &&
          !/[O0I1L]/.test(norm)
        )
      ) {
        setCodeError('Please enter the 8-character code from your slip.');
        document.getElementById('slip-code-input')?.focus();
        return;
      }
    }

    setPrintSheetUrl(uploadedSheetData.dataUrl);
    setPrintSheetSource('upload');
    setPreviousAppState('UPLOAD');
    setAppState('PRINT');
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
    setIsEditingBooth(false);
    setBoothId(cleaned);
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('booth', cleaned);
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {}
  };

  return (
    <motion.div
      key="upload-sheet-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="w-full app-vh safe-pad flex flex-col items-center relative overflow-hidden"
    >
      <div className="flex flex-col w-full items-center flex-1 overflow-y-auto overflow-x-hidden pb-4 sm:pb-[calc(env(safe-area-inset-bottom,0px)+96px)]">
        <div className="sticky top-0 w-full z-50 flex flex-col bg-[#0a0a0a]">
          <Header showSteps={false} />
        </div>

        {isDropMode && activeJob && (
          <div className="w-full max-w-2xl px-4 mt-3">
            <PrintJobStatusBanner
              job={activeJob}
              onDismiss={() => clearActiveJob()}
              onRetry={
                activeJob.status === 'rejected'
                  ? () => {
                      setUploadedSheetData(null);
                      setFileError(null);
                      clearActiveJob();
                    }
                  : undefined
              }
              retryLabel="Different file"
            />
          </div>
        )}

        <div className="w-full max-w-4xl px-4 mt-4 flex flex-col items-center gap-6">
          {getEffectiveBoothMode(booth) !== 'drop' && (
            <div className="w-full max-w-2xl flex items-center justify-between">
              <button
                onClick={() => setAppState('WELCOME')}
                className="btn-secondary !py-1 !px-2.5 !text-xs font-mono flex items-center gap-1.5"
              >
                <ArrowLeft size={13} />
                <span>Back to home</span>
              </button>
            </div>
          )}

          <div className="w-full max-w-2xl text-left">
            <h1 className="font-display uppercase text-3xl sm:text-4xl text-[#f1f1ec] leading-none mb-1">
              Upload your sticker sheet
            </h1>
            <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)]">
              Print a custom layout directly at the physical booth
            </p>
          </div>

          {boothId && !boothNotFound && !isEditingBooth ? (
            <div className="w-full max-w-2xl flex items-start justify-between gap-2 p-2.5 bg-[#141414] border border-[var(--faint)] font-mono text-xs uppercase text-left">
              <span className="text-[var(--on-surface-variant)] min-w-0 flex-1 whitespace-normal break-words leading-snug">
                Connected Booth:{' '}
                <strong className="text-[#c6ff00]">
                  {booth?.name || boothId}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setBoothIdDraft(boothId || '');
                  setIsEditingBooth(true);
                  setBoothInputError(null);
                }}
                className="inline-flex items-center min-h-[44px] px-3 shrink-0 text-xs text-[#c6ff00] hover:underline cursor-pointer font-bold whitespace-nowrap"
              >
                Change Booth
              </button>
            </div>
          ) : boothNotFound && !isEditingBooth ? (
            <div className="w-full max-w-2xl flex flex-col gap-2.5">
              <div className="w-full p-3.5 rounded-none bg-[#ff4d3d]/10 border border-[#ff4d3d]/40 text-[#ff4d3d] text-xs font-mono uppercase flex items-center justify-between gap-2 text-left">
                <div className="flex items-center gap-2 min-w-0">
                  <CircleAlert size={16} className="shrink-0 text-[#ff4d3d]" />
                  <span className="truncate">
                    Booth &quot;{boothId}&quot; not found.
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
            <form
              onSubmit={handleConnectBooth}
              className="w-full max-w-2xl flex flex-col gap-2 text-left"
            >
              <div className="flex items-stretch w-full gap-2">
                <input
                  type="text"
                  value={boothIdDraft}
                  onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
                  onChange={(e) => {
                    setBoothIdDraft(e.target.value);
                    if (boothInputError) setBoothInputError(null);
                  }}
                  placeholder="Booth ID"
                  className="flex-1 min-w-0 h-11 px-3.5 bg-[#141414] border border-[var(--faint)] focus:border-[#c6ff00] text-[#f1f1ec] placeholder:text-[var(--on-surface-variant)] font-mono text-xs uppercase outline-none transition-colors"
                />
                <button
                  type="submit"
                  disabled={!boothIdDraft.trim() || boothLoading}
                  className="btn-primary shrink-0 whitespace-nowrap h-11 !py-0 !px-4 !text-xs font-mono inline-flex items-center justify-center gap-2"
                >
                  {boothLoading ? (
                    <>
                      <RefreshCw
                        size={13}
                        className="animate-spin text-[#0a0a0a] shrink-0"
                      />
                      <span>Connecting...</span>
                    </>
                  ) : (
                    <span>Connect</span>
                  )}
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
                <p className="font-mono text-xs uppercase tracking-wider text-[#ff4d3d] px-1 text-left whitespace-normal break-words">
                  {boothInputError}
                </p>
              )}
            </form>
          )}

          {fileError && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="w-full max-w-2xl p-4 rounded-none bg-[#ff4d3d]/10 border border-[#ff4d3d]/40 text-[#ff4d3d] font-mono text-xs uppercase flex items-start gap-3 text-left"
            >
              <CircleAlert className="w-5 h-5 text-[#ff4d3d] shrink-0 mt-0.5" />
              <div className="flex-1">
                <div className="font-bold text-[#f1f1ec] mb-0.5">
                  Check your file
                </div>
                <div className="leading-relaxed">{fileError}</div>
              </div>
            </motion.div>
          )}

          {isDropMode && (
            <div className="w-full max-w-2xl text-left">
              <div className="mb-1 px-1">
                <span
                  id="guest-tag-caption"
                  className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)]"
                >
                  Your name (optional until printing)
                </span>
              </div>
              <input
                id="guest-tag"
                name="guest-tag"
                type="text"
                maxLength={30}
                placeholder="What should we call you?"
                value={userName}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="words"
                spellCheck={false}
                inputMode="text"
                enterKeyHint="done"
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                aria-labelledby="guest-tag-caption"
                onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
                onChange={(e) => setUserName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                className="w-full bg-transparent border-0 border-b border-b-[var(--faint)] focus:border-b-2 focus:border-b-[#c6ff00] py-1.5 px-1 text-[#f1f1ec] placeholder:text-[var(--on-surface-variant)] font-display text-lg sm:text-xl uppercase tracking-wider text-left transition-colors outline-none"
              />
            </div>
          )}

          {boothAccess === 'codes' && (
            <div className="w-full max-w-2xl text-left">
              <div className="mb-1 px-1">
                <label
                  htmlFor="slip-code-input"
                  className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)]"
                >
                  Code from your slip
                </label>
              </div>
              <SlipCodeInput onEnter={handleProceedToPrint} />
            </div>
          )}

          {uploadedSheetData ? (
            <div className="w-full max-w-2xl flex flex-col items-center gap-5">
              <div className="w-full flex flex-col items-center">
                <div
                  className="w-full max-w-md max-h-[50vh] flex items-center justify-center p-3 border border-[var(--faint)]"
                  style={{
                    backgroundImage:
                      'conic-gradient(#161616 90deg, #0a0a0a 90deg 180deg, #161616 180deg 270deg, #0a0a0a 270deg)',
                    backgroundSize: '16px 16px',
                  }}
                >
                  <img
                    src={uploadedSheetData.dataUrl}
                    alt="Uploaded Sticker Sheet Preview"
                    className="w-full max-h-[46vh] object-contain"
                  />
                </div>
                <div className="mt-2 text-center">
                  <div className="font-mono text-xs uppercase tracking-wider text-[#f1f1ec]">
                    {uploadedSheetData.width} × {uploadedSheetData.height} px
                  </div>
                  {!uploadedSheetData.exactSize && (
                    <div className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] mt-0.5 whitespace-normal break-words">
                      This will be scaled to fit the sheet.
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 w-full max-w-md">
                <button
                  type="button"
                  onClick={() => {
                    setUploadedSheetData(null);
                    setFileError(null);
                  }}
                  className="btn-secondary flex-1 min-h-[44px] !text-xs font-mono !py-3 whitespace-nowrap"
                >
                  Different file
                </button>
                <button
                  type="button"
                  onClick={handleProceedToPrint}
                  className="btn-primary flex-1 !text-xs font-mono !py-3"
                >
                  <span className="btn-primary-inner gap-2">
                    <span>Next</span>
                    <ArrowRight size={14} />
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-2xl flex flex-col gap-6">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,.png"
                onChange={onFileInputChange}
                className="hidden"
              />

              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isCheckingFile}
                  className="btn-primary w-full !py-4"
                >
                  <span className="btn-primary-inner gap-2 text-base font-mono">
                    {isCheckingFile ? (
                      <>
                        <RefreshCw
                          size={16}
                          className="animate-spin text-[#0a0a0a]"
                        />
                        <span>Checking file...</span>
                      </>
                    ) : (
                      <>
                        <CloudUpload size={18} />
                        <span className="whitespace-nowrap">
                          Choose sticker sheet
                        </span>
                      </>
                    )}
                  </span>
                </button>

                {hasFinePointer && (
                  <div
                    onDragEnter={onDragEnter}
                    onDragOver={onDragOver}
                    onDragLeave={onDragLeave}
                    onDrop={onDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`w-full py-8 px-4 border border-dashed transition-all cursor-pointer text-center flex flex-col items-center justify-center gap-2 ${
                      isDragOver
                        ? 'border-[#c6ff00] bg-[#c6ff00]/10 text-[#c6ff00]'
                        : 'border-[var(--faint)] bg-[#141414]/50 hover:border-[#c6ff00] text-[var(--on-surface-variant)]'
                    }`}
                  >
                    <CloudUpload
                      size={24}
                      className={
                        isDragOver
                          ? 'text-[#c6ff00]'
                          : 'text-[var(--on-surface-variant)]'
                      }
                    />
                    <span className="font-mono text-xs uppercase tracking-wider">
                      {isDragOver
                        ? 'Drop your PNG file here'
                        : 'or drop your PNG here'}
                    </span>
                  </div>
                )}
              </div>

              <details className="dm-panel rounded-none border border-[var(--faint)] bg-[#141414] w-full group">
                <summary className="list-none cursor-pointer select-none min-h-[44px] px-4 py-3 flex items-center justify-between font-mono text-xs uppercase tracking-wider text-[#f1f1ec]">
                  <span>Sheet rules</span>
                  <ChevronDown
                    size={16}
                    className="transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="px-4 pb-4">
                  <div className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)] mb-3 pb-2 border-b border-[var(--faint)]">
                    Sheet specifications &amp; checklist
                  </div>
                  <ul className="space-y-2.5 text-xs text-[#f1f1ec]/90 leading-relaxed font-sans list-none text-left">
                    <li className="flex items-start gap-2">
                      <span className="text-[#c6ff00] font-mono shrink-0">
                        •
                      </span>
                      <span>
                        <strong>
                          PNG only, with a transparent background.
                        </strong>{' '}
                        No JPG: a JPG can&apos;t be transparent, so it would be
                        cut as one big rectangle.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-[#c6ff00] font-mono shrink-0">
                        •
                      </span>
                      <span>
                        <strong>What gets cut:</strong> the cut follows every
                        pixel that is at least half opaque. Soft, anti-aliased
                        edges are fine. Anything fainter still prints, but the
                        cut doesn&apos;t go around it.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-[#c6ff00] font-mono shrink-0">
                        •
                      </span>
                      <span>
                        <strong>
                          Best size: 1216 x 2128 px (portrait, 4 x 7 in).
                        </strong>{' '}
                        It prints at exactly that size. Other sizes are scaled
                        to fit, keeping their shape, and centred on the sheet.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-[#c6ff00] font-mono shrink-0">
                        •
                      </span>
                      <span>
                        <strong>The outline is part of the sticker.</strong>{' '}
                        Spacing, distance from the edges and sticker size are
                        all measured on everything at least half opaque, outline
                        included. A white or coloured outline looks best.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-[#c6ff00] font-mono shrink-0">
                        •
                      </span>
                      <span>
                        <strong>
                          Leave transparent space between stickers:
                        </strong>{' '}
                        at least 2 mm (about 25 px at full size), or they may
                        cut as one piece.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-[#c6ff00] font-mono shrink-0">
                        •
                      </span>
                      <span>
                        <strong>
                          Keep every sticker at least 3 mm (about 40 px)
                        </strong>{' '}
                        from the edges of the sheet.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-[#c6ff00] font-mono shrink-0">
                        •
                      </span>
                      <span>
                        <strong>Make each sticker at least 10 mm across</strong>{' '}
                        (about 120 px at full size) on its longest side, and no
                        part thinner than 1 mm (about 12 px), or it&apos;s too
                        small to peel.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-[#c6ff00] font-mono shrink-0">
                        •
                      </span>
                      <span>
                        <strong>Holes:</strong> a transparent hole inside a
                        sticker is cut out only if it is bigger than about 5 mm
                        across (20 mm²). Smaller holes are left in.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-[#c6ff00] font-mono shrink-0">
                        •
                      </span>
                      <span>
                        <strong>No stray dots.</strong> Every speck that is at
                        least half opaque becomes its own tiny cut piece, and a
                        sheet with more than 200 pieces is turned away.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-[#c6ff00] font-mono shrink-0">
                        •
                      </span>
                      <span>
                        <strong>Max file size 7 MB</strong> (7 x 1024 x 1024
                        bytes, the PNG file&apos;s size).
                      </span>
                    </li>
                  </ul>
                </div>
              </details>
            </div>
          )}
        </div>

        <FooterBadges variant="inline" />
      </div>
    </motion.div>
  );
}
