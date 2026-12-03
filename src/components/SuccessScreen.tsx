import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Camera,
  Check,
  Dices,
  RefreshCw,
  Sparkles,
  Trash2,
  WandSparkles,
  X,
} from 'lucide-react';
import {
  getMemoryPhoto,
  useAppContext,
  useEventConfig,
} from '../contexts/AppContext';
import { useBooth } from '../contexts/BoothAuthContext';
import { useStickerGeneration } from '../hooks/useStickerGeneration';
import { trackMetric } from '../services/analytics';
import { assemblePrintSheetClient } from '../services/imageProcessing';
import {
  DEFAULT_CUSTOM_CONCEPTS,
  FALLBACK_LUCKY_CONCEPTS,
  suggestLuckyPrompts,
} from '../services/prompts';
import {
  getInterleavedStickers,
  scrollFieldIntoView,
} from '../utils/helpers';
import { FooterBadges } from './FooterBadges';
import { Header } from './Header';
import { StickerProgressCard } from './StickerProgressCard';

const TRANSPARENT_1PX_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

export function SuccessScreen() {
  const { booth, boothId } = useBooth();
  const {
    isGenerating,
    userName,
    finalStickerUrls,
    setFinalStickerUrls,
    setErrorMessage,
    capturedImageSrc,
    stickerHistory,
    selectedStickerUrls,
    setSelectedStickerUrls,
    clearStickerHistory,
    setAppState,
    setPreviousAppState,
    printSheetUrl,
    setPrintSheetUrl,
    printSheetSource,
    setPrintSheetSource,
    lastCompiledSelectionKey,
    setLastCompiledSelectionKey,
    addSheetToHistory,
    setMode,
    promptText,
    setPromptText,
    setIsAutoPrompt,
    eventName,
    layoutType,
    customTemplateUrl,
    retakePhoto,
    setUserName,
    includeNameOnStickers,
    setIncludeNameOnStickers,
    stickerProgress,
  } = useAppContext();

  const [, setSessionSeconds] = useState(0);
  useEffect(() => {
    let firstLoad = sessionStorage.getItem('app_first_load_time');
    if (!firstLoad) {
      firstLoad = Date.now().toString();
      sessionStorage.setItem('app_first_load_time', firstLoad);
    }
    const startMs = parseInt(firstLoad, 10);
    const interval = setInterval(() => {
      setSessionSeconds(Math.floor((Date.now() - startMs) / 1000));
    }, 1000);
    setSessionSeconds(Math.floor((Date.now() - startMs) / 1000));
    return () => clearInterval(interval);
  }, []);

  const { handleGenerate } = useStickerGeneration();
  useEventConfig();

  const [isLocalGenerating, setIsLocalGenerating] = useState(false);
  const busyGenerating = isLocalGenerating || isGenerating;
  const [showGenerateMoreModal, setShowGenerateMoreModal] = useState(false);

  const inFlightRows = stickerProgress.filter(
    (r) => r.id > 0 && r.status !== 'completed'
  );
  const loadingCards =
    inFlightRows.length > 0
      ? inFlightRows
      : Array.from({ length: 8 }, (_, idx) => ({
          id: idx + 1,
          theme: 'Staging...',
          status: 'processing' as const,
          progressText: 'Crafting...',
        }));

  const availableStickers =
    stickerHistory.length > 0 ? stickerHistory : finalStickerUrls;

  const autoSelectedOnceRef = useRef(false);
  useEffect(() => {
    if (availableStickers.length > 0 && !autoSelectedOnceRef.current) {
      autoSelectedOnceRef.current = true;
      if (selectedStickerUrls.length === 0) {
        setSelectedStickerUrls(availableStickers.slice(0, 8));
      }
    }
  }, [
    availableStickers,
    selectedStickerUrls.length,
    setSelectedStickerUrls,
  ]);

  const selectionMask = availableStickers.map((u) =>
    selectedStickerUrls.includes(u) ? 1 : 0
  );
  const selectedCount = selectedStickerUrls.length;

  const [customDraft, setCustomDraft] = useState(
    promptText || DEFAULT_CUSTOM_CONCEPTS.join('\n')
  );
  const updateCustomDraft = (val: string) => {
    setCustomDraft(val);
    setPromptText(val);
  };

  const [isRollingLucky, setIsRollingLucky] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);

  const handleRollLucky = async () => {
    trackMetric('prompt_roll_dice', boothId);
    setIsRollingLucky(true);
    try {
      const suggestion = await suggestLuckyPrompts(
        userName,
        { eventTheme: booth?.theme, themeEvery: booth?.themeEvery },
        boothId
      );
      if (suggestion && suggestion.trim()) {
        updateCustomDraft(suggestion.trim());
      }
    } catch (err: any) {
      console.warn('Gemini prompt suggestion error:', err);
      if (err?.status === 403 || err?.status === 429 || err?.limiter) {
        setErrorMessage(
          err.message || "This booth isn't making stickers right now."
        );
        return;
      }
      const picked = [...FALLBACK_LUCKY_CONCEPTS]
        .sort(() => 0.5 - Math.random())
        .slice(0, 4);
      updateCustomDraft(picked.join('\n'));
    } finally {
      setIsRollingLucky(false);
    }
  };

  const [isCompilingSheet, setIsCompilingSheet] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const handleClearStickers = () => {
    clearStickerHistory();
    setFinalStickerUrls([]);
    setSelectedStickerUrls([]);
    setLastCompiledSelectionKey('');
    setConfirmClearAll(false);
    setToastMessage('Cleared current stickers');
    setTimeout(() => setToastMessage(null), 2500);
  };

  const maxWaiting = booth?.maxWaiting ?? 0;
  const queueLength = booth?.console?.queueLength ?? 0;
  const isQueueFull = maxWaiting > 0 && queueLength >= maxWaiting;

  const handleCompileAndGoToPrint = async () => {
    setIsCompilingSheet(true);
    setErrorMessage(null);
    try {
      const sanitizedStickers = availableStickers.map((u) =>
        !u || u.length < 50 ? TRANSPARENT_1PX_PNG : u
      );
      const expandedStickers = getInterleavedStickers(
        sanitizedStickers,
        selectionMask,
        layoutType === 'grid2x3' ? 6 : 8
      );
      const selectionKey = JSON.stringify({
        expandedStickers,
        layoutType,
        customTemplateUrl,
        eventName,
      });

      if (
        printSheetUrl &&
        printSheetSource === 'generated' &&
        lastCompiledSelectionKey === selectionKey
      ) {
        setPreviousAppState('SUCCESS');
        trackMetric('sheet_compiled', boothId);
        setAppState('PRINT');
        return;
      }

      const sheetNum = Math.floor(Math.random() * 1000000);
      const compiledUrl = await assemblePrintSheetClient(
        expandedStickers,
        layoutType,
        customTemplateUrl,
        eventName,
        sheetNum
      );

      setPrintSheetUrl(compiledUrl);
      setPrintSheetSource('generated');
      setLastCompiledSelectionKey(selectionKey);
      addSheetToHistory(
        compiledUrl,
        userName ? `${userName}'s Sheet` : undefined
      );
      setPreviousAppState('SUCCESS');
      trackMetric('sheet_compiled', boothId);
      setAppState('PRINT');
    } catch (err: any) {
      console.error('Sheet generation failed:', err);
      setErrorMessage(
        'Failed to generate the sticker sheet: ' +
          (err.message || 'Unknown error')
      );
    } finally {
      setIsCompilingSheet(false);
    }
  };

  const handleGenerateCustomPrompts = async () => {
    if (
      !customDraft.trim() ||
      (includeNameOnStickers && !userName.trim()) ||
      busyGenerating
    ) {
      return;
    }

    const activePhoto = capturedImageSrc || getMemoryPhoto();
    if (!activePhoto) {
      setErrorMessage(
        'No reference photo found in memory. Please snap or upload a photo first!'
      );
      setShowCustomModal(false);
      return;
    }

    setIsLocalGenerating(true);
    setShowCustomModal(false);

    const firstConcept = customDraft
      .split(/\r?\n/)[0]
      .replace(/^[-*•\d.)\s]+/, '')
      .trim();
    setToastMessage(`Creating 8 custom stickers: "${firstConcept.slice(0, 30)}..."`);
    setTimeout(() => setToastMessage(null), 4500);

    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    setMode('individual');
    setIsAutoPrompt(false);
    setPromptText(customDraft);

    try {
      trackMetric('generate_batch_custom', boothId);
      await handleGenerate(
        activePhoto,
        8,
        customDraft,
        true,
        includeNameOnStickers,
        {
          eventTheme: booth?.theme,
          themeEvery: booth?.themeEvery,
        }
      );
    } catch (err: any) {
      console.error('In-place custom prompt generation failed:', err);
      setErrorMessage(
        err?.message || 'Failed to generate custom prompt stickers.'
      );
    } finally {
      setIsLocalGenerating(false);
    }
  };

  const openGenerateMoreModal = () => {
    if (!busyGenerating) {
      setShowGenerateMoreModal(true);
    }
  };

  const handleGenerateMoreBatch = async () => {
    if (busyGenerating || (includeNameOnStickers && !userName.trim())) return;
    setShowGenerateMoreModal(false);

    const activePhoto = capturedImageSrc || getMemoryPhoto();
    if (!activePhoto) {
      setErrorMessage(
        'No reference photo found in memory. Please snap or upload a photo first!'
      );
      return;
    }

    setIsLocalGenerating(true);
    setToastMessage('Generating 8 additional stickers with your photo...');
    setTimeout(() => setToastMessage(null), 4500);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    try {
      trackMetric('generate_batch_more', boothId);
      await handleGenerate(
        activePhoto,
        8,
        undefined,
        true,
        includeNameOnStickers,
        {
          eventTheme: booth?.theme,
          themeEvery: booth?.themeEvery,
        }
      );
    } catch (err: any) {
      console.error('In-place generate more failed:', err);
      setErrorMessage(err?.message || 'Failed to generate more stickers.');
    } finally {
      setIsLocalGenerating(false);
    }
  };

  return (
    <motion.div
      key="screen-success"
      className="w-full app-vh safe-pad flex flex-col items-center justify-between z-10 text-center overflow-hidden"
    >
      <div className="flex flex-col items-center justify-between relative w-full h-full overflow-hidden">
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="fixed top-28 left-1/2 -translate-x-1/2 z-[9999] toast-box"
            >
              {toastMessage}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="w-full flex flex-col items-center justify-start flex-1 shrink-0 overflow-hidden h-full">
          <div className="flex flex-col w-full items-center flex-1 overflow-y-auto overflow-x-hidden pb-32 sm:pb-28">
            <div className="sticky top-0 w-full z-50 flex flex-col bg-[#0a0a0a]">
              <Header
                currentStep={2}
                onPrev={() => setAppState('WELCOME')}
                prevLabel="Back to camera"
                onNext={handleCompileAndGoToPrint}
                nextLabel="Go to print"
                nextDisabled={
                  isCompilingSheet ||
                  isQueueFull ||
                  selectedCount === 0 ||
                  selectedCount > 8
                }
                nextLoading={isCompilingSheet}
              />

              {availableStickers.length > 0 && (
                <div
                  className={`w-full py-2 px-4 font-mono text-xs uppercase flex items-center justify-between gap-3 select-none border-b transition-colors ${
                    selectedCount > 8
                      ? 'bg-[#ff4d3d]/10 text-[#ff4d3d] border-[#ff4d3d]/40'
                      : selectedCount === 0
                      ? 'bg-[#141414] text-[#c6ff00] border-[var(--faint)]'
                      : 'bg-[#141414] text-[#f1f1ec] border-[var(--faint)]'
                  }`}
                >
                  <div className="flex items-center gap-2 flex-1 text-left min-w-0">
                    {selectedCount > 8 ? (
                      <>
                        <span className="w-2 h-2 bg-[#ff4d3d] shrink-0 animate-pulse" />
                        <span className="truncate">
                          Maximum 8 stickers on a sheet. Please deselect{' '}
                          {selectedCount - 8}.
                        </span>
                      </>
                    ) : selectedCount === 0 ? (
                      <>
                        <span className="w-2 h-2 bg-[#c6ff00] shrink-0" />
                        <span className="truncate">
                          Select up to 8 stickers below for your print sheet.
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="w-2 h-2 bg-[#c6ff00] shrink-0" />
                        <span className="truncate">
                          {selectedCount} of 8 stickers selected for print sheet
                        </span>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="w-full max-w-6xl px-3 md:px-6 mx-auto mt-2 pb-28">
              {isQueueFull && (
                <div className="w-full shrink-0 px-2 mb-3">
                  <div className="w-full p-2 bg-[#ff4d3d]/10 border border-[#ff4d3d]/40 text-[#ff4d3d] rounded-none text-center font-mono text-xs uppercase">
                    <span className="font-bold">Queue Full:</span> Please try
                    again later!
                  </div>
                </div>
              )}

              {busyGenerating && (
                <div className="w-full mb-4 px-1">
                  <div className="w-full bg-[#141414] border-2 border-[#c6ff00] p-3 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-[0_0_25px_rgba(198,255,0,0.18)] animate-[toast-enter_0.25s_ease-out]">
                    <div className="flex items-center gap-3 w-full sm:w-auto min-w-0">
                      <div className="w-9 h-9 bg-black/60 border border-[#c6ff00] flex items-center justify-center shrink-0">
                        <Sparkles
                          size={20}
                          className="animate-spin text-[#c6ff00]"
                        />
                      </div>
                      <div className="flex flex-col min-w-0 flex-1 text-left">
                        <div className="flex items-center gap-2">
                          <span className="font-display uppercase text-base sm:text-lg text-[#f1f1ec] leading-none tracking-wide">
                            Gemini is making your custom stickers
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[var(--on-surface-variant)] uppercase truncate mt-0.5">
                          {promptText
                            ? `Theme: "${promptText
                                .split('\n')[0]
                                .replace(/^[-*•\d.)\s]+/, '')
                                .slice(0, 45)}"`
                            : 'Using your saved photo in memory...'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto shrink-0 border-t sm:border-t-0 border-[var(--faint)] pt-2 sm:pt-0">
                      <span className="font-mono text-xs uppercase text-[#c6ff00] font-bold">
                        {
                          stickerProgress.filter(
                            (r) => r.id > 0 && r.status === 'completed'
                          ).length
                        }{' '}
                        / {stickerProgress.filter((r) => r.id > 0).length || 8}{' '}
                        Ready
                      </span>
                      <div className="w-24 sm:w-32 h-2.5 bg-black/60 border border-[var(--faint)] overflow-hidden">
                        <div
                          className="h-full bg-[#c6ff00] transition-all duration-300"
                          style={{
                            width: `${Math.round(
                              (stickerProgress.filter(
                                (r) => r.id > 0 && r.status === 'completed'
                              ).length /
                                (stickerProgress.filter((r) => r.id > 0)
                                  .length || 8)) *
                                100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-col md:flex-row gap-6 items-start justify-center w-full">
                <div className="flex-1 w-full min-w-0">
                  {availableStickers.length > 0 && (
                    <div className="flex items-center justify-between gap-2 w-full px-2 mb-3">
                      <span className="font-mono text-[10px] uppercase tracking-wide text-[var(--on-surface-variant)] whitespace-nowrap truncate">
                        Generated Stickers ({selectedCount}/
                        {Math.min(8, availableStickers.length)})
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {selectedCount > 0 && (
                          <button
                            onClick={() => setSelectedStickerUrls([])}
                            className="btn-secondary !min-h-0 !py-1 !px-2 !text-[10px] !tracking-wide flex items-center gap-1"
                          >
                            <X size={10} /> Deselect All
                          </button>
                        )}
                        {selectedCount <
                          Math.min(8, availableStickers.length) && (
                          <button
                            onClick={() =>
                              setSelectedStickerUrls(
                                availableStickers.slice(0, 8)
                              )
                            }
                            className="btn-primary !min-h-0 !py-1 !px-2 !text-[10px] !tracking-wide font-mono flex items-center gap-1"
                          >
                            <Check size={10} /> Select Latest 8
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {availableStickers.length === 0 && !busyGenerating ? (
                    <div className="w-full flex flex-col items-center justify-center py-16 px-4 text-center">
                      {capturedImageSrc ? (
                        <div className="relative mb-5">
                          <img
                            src={capturedImageSrc}
                            alt="Your photo"
                            className="w-24 h-24 rounded-none object-cover border border-[var(--faint)] bg-[#0a0a0a]"
                          />
                          <div className="absolute -bottom-1 -right-1 bg-[#c6ff00] text-[#0a0a0a] rounded-none p-1 border border-[#0a0a0a]">
                            <Check size={12} className="stroke-[3]" />
                          </div>
                        </div>
                      ) : (
                        <div className="w-14 h-14 mb-4 rounded-none bg-black/40 border border-[var(--faint)] flex items-center justify-center text-[#c6ff00]">
                          <Sparkles size={22} />
                        </div>
                      )}
                      <h3 className="font-display uppercase text-xl text-[#f1f1ec] mb-1.5">
                        {capturedImageSrc
                          ? 'Your photo is saved & ready!'
                          : 'Ready to generate stickers'}
                      </h3>
                      <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] max-w-sm mb-6 leading-relaxed">
                        {capturedImageSrc
                          ? 'Current stickers cleared. You can generate a fresh batch using your photo anytime.'
                          : 'Use the action buttons to create custom stickers.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                          onClick={openGenerateMoreModal}
                          disabled={busyGenerating}
                          className="btn-primary !text-xs !py-2.5 !px-5 font-mono"
                        >
                          <Sparkles size={14} className="mr-1.5" /> Generate
                          More
                        </button>
                        <button
                          onClick={() => {
                            setShowCustomModal(true);
                            if (!customDraft || !customDraft.trim()) {
                              updateCustomDraft(
                                DEFAULT_CUSTOM_CONCEPTS.join('\n')
                              );
                            }
                          }}
                          disabled={busyGenerating}
                          className="btn-secondary !text-xs !py-2.5 !px-5 font-mono"
                        >
                          <WandSparkles size={14} className="mr-1.5" /> Custom
                          Prompt
                        </button>
                        <button
                          onClick={retakePhoto}
                          disabled={busyGenerating}
                          className="btn-secondary !text-xs !py-2.5 !px-5 font-mono"
                        >
                          <Camera size={14} className="mr-1.5" /> Retake Picture
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-3 w-full grid-cols-2 sm:grid-cols-3 md:grid-cols-4 px-1">
                      {busyGenerating &&
                        loadingCards.map((row, idx) => (
                          <div
                            key={`loading-card-${row.id}-${idx}`}
                            className="flex flex-col gap-2 relative"
                          >
                            <StickerProgressCard
                              row={row}
                              displayIndex={idx + 1}
                            />
                          </div>
                        ))}

                      {availableStickers.map((url, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col gap-2 relative"
                        >
                          <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: idx * 0.03 }}
                            onClick={() => {
                              const target = availableStickers[idx];
                              let next = [...selectedStickerUrls];
                              if (next.includes(target)) {
                                next = next.filter((u) => u !== target);
                              } else if (next.length < 8) {
                                next.push(target);
                              } else {
                                setToastMessage(
                                  'You can only select up to 8 stickers for printing.'
                                );
                                setTimeout(() => setToastMessage(null), 3000);
                              }
                              setSelectedStickerUrls(next);
                            }}
                            className={`aspect-square rounded-none bg-[#0a0a0a] flex items-center justify-center overflow-hidden border relative group transition-colors cursor-pointer ${
                              selectionMask[idx] > 0
                                ? 'border-[#c6ff00] border-2'
                                : 'border-[var(--faint)] opacity-80 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={url}
                              alt={`Sticker ${idx + 1}`}
                              className="w-full h-full object-contain p-3 relative z-10 filter drop-shadow-[0_8px_8px_rgba(0,0,0,0.5)] group-hover:scale-110 transition-transform duration-500"
                            />
                            {selectionMask[idx] > 0 && (
                              <div className="absolute top-2 right-2 bg-[#c6ff00] text-[#0a0a0a] rounded-none p-1 z-20">
                                <Check size={12} className="stroke-[3]" />
                              </div>
                            )}
                          </motion.div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="w-full md:w-56 lg:w-64 shrink-0 grid grid-cols-2 md:flex md:flex-col gap-2 sm:gap-2.5 md:gap-3 md:sticky md:top-28 z-30">
                  <div className="hidden md:flex flex-col gap-1 px-1 mb-0.5">
                    <span className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)]">
                      Actions
                    </span>
                    <div className="w-full h-[1px] bg-[var(--faint)]" />
                  </div>

                  <button
                    onClick={() => {
                      setShowCustomModal(true);
                      if (!customDraft || !customDraft.trim()) {
                        updateCustomDraft(DEFAULT_CUSTOM_CONCEPTS.join('\n'));
                      }
                    }}
                    disabled={busyGenerating}
                    className="btn-secondary w-full"
                  >
                    {busyGenerating ? (
                      <>
                        <RefreshCw
                          size={14}
                          className="mr-1.5 shrink-0 animate-spin text-[#c6ff00]"
                        />
                        <span className="truncate">Generating...</span>
                      </>
                    ) : (
                      <>
                        <WandSparkles size={14} className="mr-1.5 shrink-0" />
                        <span className="truncate">Custom Prompt</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={openGenerateMoreModal}
                    disabled={busyGenerating}
                    className="btn-secondary w-full"
                  >
                    <Sparkles
                      size={14}
                      className={`mr-1.5 shrink-0 ${
                        busyGenerating ? 'animate-spin text-[#c6ff00]' : ''
                      }`}
                    />
                    <span className="truncate">
                      {busyGenerating ? 'Generating...' : 'Generate More'}
                    </span>
                  </button>

                  {availableStickers.length > 0 &&
                    (confirmClearAll ? (
                      <div className="w-full col-span-2 md:col-span-1 p-2.5 bg-[#141414] border border-[#ff4d3d] flex flex-col gap-2 rounded-none">
                        <div className="font-mono text-xs text-[#ff4d3d] uppercase tracking-wider text-center">
                          Clear all stickers?
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={handleClearStickers}
                            className="btn-destructive flex-1 !py-1 !text-xs"
                          >
                            <Trash2 size={12} className="mr-1 inline" /> Clear
                          </button>
                          <button
                            onClick={() => setConfirmClearAll(false)}
                            className="btn-secondary flex-1 !py-1 !text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmClearAll(true)}
                        disabled={busyGenerating}
                        className="btn-destructive w-full"
                      >
                        <Trash2 size={14} className="mr-1.5 shrink-0" />
                        <span className="truncate">Clear</span>
                      </button>
                    ))}

                  <button
                    onClick={retakePhoto}
                    disabled={busyGenerating}
                    className="btn-secondary w-full"
                  >
                    <Camera size={14} className="mr-1.5 shrink-0" />
                    <span className="truncate">Retake photo</span>
                  </button>
                </div>
              </div>

              <FooterBadges variant="inline" />
            </div>

            {availableStickers.length > 0 && (
              <div className="fixed bottom-[max(env(safe-area-inset-bottom,16px),16px)] left-0 right-0 px-4 pb-[env(safe-area-inset-bottom,0px)] flex justify-center pointer-events-none z-40">
                <div className="w-full max-w-sm pointer-events-auto">
                  <button
                    onClick={handleCompileAndGoToPrint}
                    disabled={
                      isCompilingSheet ||
                      isQueueFull ||
                      selectedCount === 0 ||
                      selectedCount > 8
                    }
                    className="btn-primary w-full"
                  >
                    <span className="btn-primary-inner min-h-[48px] px-5 text-xl font-display uppercase tracking-wider gap-2">
                      {isCompilingSheet ? (
                        <>
                          <RefreshCw
                            size={16}
                            className="animate-spin text-[#0a0a0a]"
                          />
                          <span>Compiling Sheet...</span>
                        </>
                      ) : (
                        <>
                          <span className="truncate">
                            Print Sheet ({selectedCount}/8)
                          </span>
                          <ArrowRight size={16} className="shrink-0" />
                        </>
                      )}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Custom Sticker Prompts Modal */}
        {showCustomModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 dm-modal-overlay"
            onClick={() => setShowCustomModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg dm-panel rounded-none border border-[var(--faint)] bg-[#141414] p-6 flex flex-col gap-4 relative overflow-hidden text-left shadow-none"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <WandSparkles
                      size={18}
                      className="text-[#c6ff00] shrink-0"
                    />
                    <h2 className="font-display uppercase text-2xl text-[#f1f1ec] leading-none">
                      Custom Sticker Prompts
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCustomModal(false)}
                    aria-label="Close"
                    title="Close"
                    className="w-7 h-7 flex items-center justify-center border border-[var(--faint)] bg-[#0a0a0a] text-[var(--on-surface-variant)] hover:text-[#c6ff00] hover:border-[#c6ff00] transition-colors cursor-pointer shrink-0"
                  >
                    <X size={14} />
                  </button>
                </div>
                <div className="w-full h-[1px] bg-[var(--faint)] mt-2" />
              </div>

              {(() => {
                const refPhoto = capturedImageSrc || getMemoryPhoto();
                return (
                  <div className="flex items-center gap-3 p-2.5 bg-black/40 border border-[var(--faint)]">
                    {refPhoto ? (
                      <div className="relative shrink-0">
                        <img
                          src={refPhoto}
                          alt="Active reference photo"
                          className="w-10 h-10 object-cover border border-[#c6ff00] bg-black"
                        />
                        <div className="absolute -bottom-1 -right-1 bg-[#c6ff00] text-[#0a0a0a] p-0.5 border border-[#0a0a0a]">
                          <Check size={10} className="stroke-[3]" />
                        </div>
                      </div>
                    ) : (
                      <div className="w-10 h-10 bg-black/60 border border-[var(--faint)] flex items-center justify-center text-[#ff4d3d] shrink-0">
                        <Camera size={16} />
                      </div>
                    )}
                    <div className="flex flex-col min-w-0 text-left">
                      <span className="font-mono text-xs uppercase font-bold text-[#f1f1ec] flex items-center gap-1.5">
                        <Sparkles size={12} className="text-[#c6ff00]" />
                        {refPhoto
                          ? 'Photo Locked In Memory'
                          : 'No Photo In Memory'}
                      </span>
                      <span className="font-mono text-[10px] uppercase text-[var(--on-surface-variant)] truncate">
                        {refPhoto
                          ? 'New stickers will preserve your facial likeness'
                          : 'Please snap or upload a photo first'}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="relative w-full">
                <textarea
                  className="w-full h-40 bg-transparent border-0 border-b border-b-[var(--faint)] focus:border-b-2 focus:border-b-[#c6ff00] p-3 text-xs sm:text-sm text-[#f1f1ec] placeholder:text-[var(--on-surface-variant)] resize-none outline-none font-mono uppercase"
                  value={customDraft}
                  onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
                  onChange={(e) => updateCustomDraft(e.target.value)}
                  placeholder={
                    isRollingLucky
                      ? 'GEMINI IS DREAMING UP 4 RANDOM CONCEPTS...'
                      : `ENTER CONCEPTS LINE-BY-LINE:\nCONCEPT 1...\nCONCEPT 2...\nCONCEPT 3...\nCONCEPT 4...`
                  }
                  disabled={isRollingLucky}
                />
                {isRollingLucky && (
                  <div className="absolute inset-0 bg-[#0a0a0a]/80 flex flex-col items-center justify-center gap-2 text-[#c6ff00] text-xs font-mono uppercase">
                    <RefreshCw
                      size={20}
                      className="animate-spin text-[#c6ff00]"
                    />
                    <span>Rolling random concepts...</span>
                  </div>
                )}
              </div>

              <div className="p-3.5 bg-black/40 border border-[var(--faint)] rounded-none flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)]">
                    Want your name on stickers?
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setIncludeNameOnStickers(!includeNameOnStickers)
                    }
                    className="move-toggle-pill"
                    aria-pressed={includeNameOnStickers}
                  >
                    <span
                      className={`move-toggle-dot ${
                        includeNameOnStickers ? 'active' : 'inactive'
                      }`}
                    />
                    <span>{includeNameOnStickers ? 'YES' : 'NO'}</span>
                  </button>
                </div>

                {includeNameOnStickers && (
                  <div className="flex items-center gap-2 pt-2 border-t border-[var(--faint)]">
                    <span className="font-mono text-xs uppercase text-[var(--on-surface-variant)] shrink-0">
                      Name:
                    </span>
                    <input
                      type="text"
                      required={true}
                      aria-required="true"
                      maxLength={30}
                      value={userName}
                      onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder="Enter your name"
                      className={`flex-1 bg-transparent border-0 border-b ${
                        userName.trim()
                          ? 'border-b-[var(--faint)] focus:border-b-2 focus:border-b-[#c6ff00]'
                          : 'border-b-2 border-b-[#ff4d3d]'
                      } px-2 py-1 text-xs text-[#f1f1ec] font-mono uppercase outline-none`}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full pt-1">
                <button
                  type="button"
                  onClick={handleRollLucky}
                  disabled={isRollingLucky || busyGenerating}
                  className="btn-secondary !text-xs font-mono flex items-center justify-center gap-2"
                  title="Roll the dice for 4 new random Gemini prompts"
                >
                  <Dices
                    size={16}
                    className={`text-[#c6ff00] shrink-0 ${
                      isRollingLucky ? 'animate-spin' : ''
                    }`}
                  />
                  <span>
                    {isRollingLucky ? 'Rolling...' : "I'm Feeling Lucky"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateCustomPrompts}
                  disabled={
                    busyGenerating ||
                    isRollingLucky ||
                    !customDraft.trim() ||
                    (includeNameOnStickers && !userName.trim())
                  }
                  className="btn-primary !text-xs font-mono"
                >
                  <span className="btn-primary-inner gap-2">
                    <Sparkles
                      size={16}
                      className={busyGenerating ? 'animate-spin' : ''}
                    />
                    <span>
                      {busyGenerating ? 'Generating...' : 'Generate stickers'}
                    </span>
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Generate More Modal */}
        {showGenerateMoreModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 dm-modal-overlay"
            onClick={() => setShowGenerateMoreModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md dm-panel rounded-none border border-[var(--faint)] bg-[#141414] p-6 flex flex-col gap-4 relative text-left shadow-none"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles size={18} className="text-[#c6ff00] shrink-0" />
                    <h2 className="font-display uppercase text-2xl text-[#f1f1ec] leading-none">
                      Generate stickers
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGenerateMoreModal(false)}
                    aria-label="Close"
                    title="Close"
                    className="w-7 h-7 flex items-center justify-center border border-[var(--faint)] bg-[#0a0a0a] text-[var(--on-surface-variant)] hover:text-[#c6ff00] hover:border-[#c6ff00] transition-colors cursor-pointer shrink-0"
                  >
                    <X size={14} />
                  </button>
                </div>
                <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] whitespace-normal break-words">
                  Choose whether to include your name on the new stickers.
                </p>
                <div className="w-full h-[1px] bg-[var(--faint)] mt-2" />
              </div>

              {(() => {
                const refPhoto = capturedImageSrc || getMemoryPhoto();
                return (
                  <div className="flex items-center gap-3 p-2.5 bg-black/40 border border-[var(--faint)]">
                    {refPhoto ? (
                      <div className="relative shrink-0">
                        <img
                          src={refPhoto}
                          alt="Active reference photo"
                          className="w-10 h-10 object-cover border border-[#c6ff00] bg-black"
                        />
                        <div className="absolute -bottom-1 -right-1 bg-[#c6ff00] text-[#0a0a0a] p-0.5 border border-[#0a0a0a]">
                          <Check size={10} className="stroke-[3]" />
                        </div>
                      </div>
                    ) : (
                      <div className="w-10 h-10 bg-black/60 border border-[var(--faint)] flex items-center justify-center text-[#ff4d3d] shrink-0">
                        <Camera size={16} />
                      </div>
                    )}
                    <div className="flex flex-col min-w-0 text-left">
                      <span className="font-mono text-xs uppercase font-bold text-[#f1f1ec] flex items-center gap-1.5">
                        <Sparkles size={12} className="text-[#c6ff00]" />
                        {refPhoto
                          ? 'Photo Locked In Memory'
                          : 'No Photo In Memory'}
                      </span>
                      <span className="font-mono text-[10px] uppercase text-[var(--on-surface-variant)] truncate">
                        {refPhoto
                          ? 'New stickers will preserve your facial likeness'
                          : 'Please snap or upload a photo first'}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="p-3.5 bg-black/40 border border-[var(--faint)] rounded-none flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)]">
                    Want your name on stickers?
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setIncludeNameOnStickers(!includeNameOnStickers)
                    }
                    className="move-toggle-pill"
                    aria-pressed={includeNameOnStickers}
                  >
                    <span
                      className={`move-toggle-dot ${
                        includeNameOnStickers ? 'active' : 'inactive'
                      }`}
                    />
                    <span>{includeNameOnStickers ? 'YES' : 'NO'}</span>
                  </button>
                </div>

                {includeNameOnStickers && (
                  <div className="flex items-center gap-2 pt-2 border-t border-[var(--faint)]">
                    <span className="font-mono text-xs uppercase text-[var(--on-surface-variant)] shrink-0">
                      Name:
                    </span>
                    <input
                      type="text"
                      required={true}
                      aria-required="true"
                      maxLength={30}
                      value={userName}
                      onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder="Enter your name"
                      className={`flex-1 bg-transparent border-0 border-b ${
                        userName.trim()
                          ? 'border-b-[var(--faint)] focus:border-b-2 focus:border-b-[#c6ff00]'
                          : 'border-b-2 border-b-[#ff4d3d]'
                      } px-2 py-1 text-xs text-[#f1f1ec] font-mono uppercase outline-none`}
                    />
                  </div>
                )}
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowGenerateMoreModal(false)}
                  className="btn-secondary flex-1 !text-xs font-mono"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleGenerateMoreBatch}
                  disabled={
                    busyGenerating ||
                    (includeNameOnStickers && !userName.trim())
                  }
                  className="btn-primary flex-1 !text-xs font-mono"
                >
                  <span className="btn-primary-inner gap-2">
                    <Sparkles
                      size={14}
                      className={busyGenerating ? 'animate-spin' : ''}
                    />
                    <span>
                      {busyGenerating ? 'Generating...' : 'Generate 8'}
                    </span>
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
