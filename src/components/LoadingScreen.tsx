import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  LoaderCircle,
  Palette,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import { useStickerGeneration } from '../hooks/useStickerGeneration';
import { FooterBadges } from './FooterBadges';
import { Header } from './Header';
import { ParticleOrb } from './ParticleOrb';
import { StickerProgressCard } from './StickerProgressCard';

export function LoadingScreen() {
  const {
    isDebugMode,
    stickerProgress,
    verboseLogs,
    capturedImageSrc,
    setAppState,
    finalStickerUrls,
    stickerHistory,
    printSheetUrl,
  } = useAppContext();

  const hasAnyStickers =
    (stickerHistory?.length ?? 0) > 0 || (finalStickerUrls?.length ?? 0) > 0;

  const { proceedWithReadyStickers } = useStickerGeneration();
  const logEndRef = useRef<HTMLDivElement>(null);
  const [showSlowFallback, setShowSlowFallback] = useState(false);

  useEffect(() => {
    const start = Date.now();
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - start) / 1000);
      if (elapsed >= 60) {
        setShowSlowFallback(true);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [verboseLogs]);

  const uploadRow = stickerProgress.find((r) => r.id === 0);
  const stickerRows = stickerProgress.filter((r) => r.id > 0).slice(0, 8);

  return (
    <motion.div
      key="screen-loading"
      className="w-full app-vh safe-pad flex flex-col items-center justify-between p-3 md:p-5 max-w-6xl mx-auto z-10 text-center overflow-hidden"
    >
      <div className="flex flex-col items-center justify-between relative w-full h-full overflow-hidden">
        <Header
          currentStep={2}
          onPrev={() => setAppState('WELCOME')}
          prevLabel="Back to camera"
          onNext={hasAnyStickers ? () => setAppState('SUCCESS') : undefined}
          nextLabel="View sticker selection"
        />

        <div className="flex flex-col w-full max-w-[640px] items-center flex-1 my-2 overflow-y-auto overflow-x-hidden gap-4 mx-auto pt-2 px-2 pb-4 sm:pb-[calc(env(safe-area-inset-bottom,0px)+96px)]">
          {finalStickerUrls.length > 0 ? (
            <div className="w-full max-w-[540px] flex items-center justify-between p-2.5 bg-[#141414] border border-[#c6ff00]/40 font-mono text-xs uppercase gap-2 my-2">
              <span className="text-[#c6ff00] text-xs font-bold flex items-center gap-1.5 whitespace-normal break-words">
                <Sparkles size={13} className="shrink-0 text-[#c6ff00]" />
                {finalStickerUrls.length} sticker
                {finalStickerUrls.length > 1 ? 's' : ''} ready!
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setAppState('SUCCESS')}
                  className="btn-primary !py-1 !px-3 !text-xs flex items-center gap-1 cursor-pointer"
                >
                  <span>View stickers so far</span>
                  <ArrowRight size={12} />
                </button>
                {printSheetUrl && (
                  <button
                    type="button"
                    onClick={() => setAppState('PRINT')}
                    className="btn-secondary !py-1 !px-2.5 !text-xs"
                  >
                    Print Sheet
                  </button>
                )}
              </div>
            </div>
          ) : hasAnyStickers ? (
            <div className="w-full max-w-[540px] flex items-center justify-between p-2.5 bg-[#141414] border border-[var(--faint)] font-mono text-xs uppercase gap-2 my-2">
              <span className="text-[var(--on-surface-variant)] text-xs whitespace-normal break-words">
                Stickers generating in background
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setAppState('SUCCESS')}
                  className="btn-secondary !py-1 !px-2.5 !text-xs"
                >
                  Stickers (Page 2)
                </button>
                {printSheetUrl && (
                  <button
                    type="button"
                    onClick={() => setAppState('PRINT')}
                    className="btn-primary !py-1 !px-2.5 !text-xs"
                  >
                    Print Sheet (Page 3)
                  </button>
                )}
              </div>
            </div>
          ) : null}

          <div className="w-full max-w-[360px] sm:max-w-[400px] aspect-[3/4] max-h-[48vh] relative rounded-none overflow-hidden bg-[#0a0a0a] border border-[var(--faint)] flex items-center justify-center shrink-0">
            {capturedImageSrc ? (
              <img
                src={capturedImageSrc}
                alt="Original selfie"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex items-center gap-2 text-[var(--on-surface-variant)] font-mono text-xs uppercase">
                <LoaderCircle className="w-5 h-5 animate-spin" />
                <span>Camera Feed</span>
              </div>
            )}

            {uploadRow && uploadRow.status !== 'completed' && (
              <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center p-4 text-center z-20">
                <ParticleOrb variant="retrying" size={72} className="mb-2" />
                <span className="font-mono text-xs uppercase font-bold text-[#f1f1ec] mb-1">
                  Uploading Original
                </span>
                <span className="font-mono text-xs text-[#c6ff00] uppercase tracking-wider animate-pulse whitespace-normal break-words">
                  {uploadRow.progressText}
                </span>
              </div>
            )}

            <div className="absolute inset-0 bg-gradient-to-b from-[#c6ff00]/0 via-[#c6ff00]/10 to-[#c6ff00]/0 ai-scanner-line z-10 pointer-events-none" />
          </div>

          <div className="w-full flex flex-col shrink-0 gap-2.5">
            <div className="flex items-center justify-between font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)] px-1">
              <span className="flex items-center gap-2 text-[#f1f1ec]">
                <span className="w-2 h-2 bg-[#c6ff00]" />
                <span>GEMINI AI GENERATING</span>
              </span>
              <div className="flex items-center gap-1.5 text-[#c6ff00]">
                <Palette size={12} />
                <span>APPLYING STYLES...</span>
              </div>
            </div>

            <div className="w-full h-[2px] bg-[var(--faint)] relative overflow-hidden">
              <div
                className="h-full bg-[#c6ff00] transition-all duration-300"
                style={{
                  width: `${Math.max(
                    8,
                    Math.round(
                      (stickerRows.filter((r) => r.status === 'completed')
                        .length /
                        (stickerRows.length || 8)) *
                        100
                    )
                  )}%`,
                }}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 md:gap-4 w-full mt-1">
              {stickerRows.map((row) => (
                <StickerProgressCard key={row.id} row={row} />
              ))}
            </div>
          </div>

          {isDebugMode && verboseLogs.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full max-w-2xl bg-[#141414] border border-[var(--faint)] flex flex-col overflow-hidden flex-shrink-0"
            >
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--faint)] font-mono text-xs uppercase tracking-wider text-[#f1f1ec] bg-black/40">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[#c6ff00]" />
                  <span>Verbose Developer Log Terminal</span>
                </div>
                <div className="flex items-center gap-1 text-xs text-[#c6ff00]">
                  <LoaderCircle className="w-3 h-3 animate-spin" />
                  <span>Streaming...</span>
                </div>
              </div>
              <div className="h-40 overflow-y-auto p-4 font-mono text-xs text-left flex flex-col gap-2 scrollbar-none">
                {verboseLogs.map((line, idx) => (
                  <div
                    key={idx}
                    className="break-words text-[#c6ff00] leading-relaxed font-light border-l-2 border-[#c6ff00]/40 pl-3 py-0.5"
                  >
                    {line}
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            </motion.div>
          )}

          {showSlowFallback && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="mt-6 w-full max-w-md p-5 bg-[#141414] border border-[#c6ff00]/40 text-center flex flex-col gap-3 items-center flex-shrink-0"
            >
              <div className="text-[#c6ff00] font-mono text-xs uppercase tracking-wider flex items-center gap-1.5 justify-center">
                <Sparkles size={14} className="text-[#c6ff00]" />
                <span>Things are taking a while...</span>
              </div>
              <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] leading-relaxed">
                Some stickers are taking slightly longer to render. You
                don&apos;t have to wait! You can proceed now and compile your
                layout using whichever stickers are already completed.
              </p>
              {stickerRows.some(
                (r) => r.status === 'completed' && r.stickerUrl
              ) ? (
                <button
                  onClick={proceedWithReadyStickers}
                  className="btn-primary w-full"
                >
                  <span className="btn-primary-inner text-base gap-2">
                    <span>
                      Use{' '}
                      {
                        stickerRows.filter(
                          (r) => r.status === 'completed' && r.stickerUrl
                        ).length
                      }{' '}
                      Ready Stickers
                    </span>
                    <ArrowRight size={16} />
                  </span>
                </button>
              ) : (
                <span className="font-mono text-xs uppercase text-[#ff4d3d] mt-1 flex items-center gap-1.5">
                  <LoaderCircle className="w-3" size={12} />
                  Waiting for at least 1 sticker to complete...
                </span>
              )}
            </motion.div>
          )}

          <FooterBadges variant="inline" />
        </div>
      </div>
    </motion.div>
  );
}
