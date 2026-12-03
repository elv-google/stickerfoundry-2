import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Layers,
  Maximize2,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { SheetHistoryItem } from '../types';
import { useAppContext } from '../contexts/AppContext';
import {
  getEffectiveBoothMode,
  useBooth,
} from '../contexts/BoothAuthContext';
import { trackMetric } from '../services/analytics';
import { downloadImage } from '../utils/helpers';

export function SheetHistoryDrawer() {
  const {
    appState,
    setPreviousAppState,
    sheetHistory,
    deleteSheetFromHistory,
    setPrintSheetUrl,
    setPrintSheetSource,
    setAppState,
    clearSheetHistory,
  } = useAppContext();
  const { booth, boothId } = useBooth();

  const [isOpen, setIsOpen] = useState(false);
  const [zoomedItem, setZoomedItem] = useState<SheetHistoryItem | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!isOpen || sheetHistory.length === 0) {
      setConfirmClear(false);
    }
  }, [isOpen, sheetHistory.length]);

  const handleLoadForPrint = (item: SheetHistoryItem) => {
    trackMetric('sheet_history_reprint', boothId);
    if (appState !== 'PRINT') {
      setPreviousAppState(appState);
    }
    setPrintSheetUrl(item.sheetUrl);
    setPrintSheetSource(
      getEffectiveBoothMode(booth) === 'drop' ? 'upload' : 'generated'
    );
    setAppState('PRINT');
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setConfirmClear(false);
      setIsOpen(false);
    }
  };

  const handleDownload = (item: SheetHistoryItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const filename = `sticker-sheet-${new Date(item.createdAt)
      .toISOString()
      .slice(0, 10)}.png`;
    downloadImage(item.sheetUrl, filename);
    trackMetric('sheet_downloaded_png', boothId);
  };

  const formatTimestamp = (ts: number) => {
    try {
      const diffSec = Math.floor((Date.now() - ts) / 1000);
      if (diffSec < 60) return 'Just now';
      if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
      return new Date(ts).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const count = sheetHistory.length;

  return (
    <>
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed right-0 top-24 z-40 flex items-center gap-1.5 pl-2.5 pr-2 py-2 rounded-none bg-[#141414] hover:bg-[#1a1a1a] text-[#f1f1ec] border-l border-y border-[var(--faint)] transition-all cursor-pointer group font-mono"
          title="Open Sticker Sheet History"
          aria-label="Open Sticker Sheet History"
        >
          <ChevronLeft
            size={15}
            className="text-[var(--on-surface-variant)] group-hover:text-[#f1f1ec] transition-transform group-hover:-translate-x-0.5"
          />
          <span className="px-1.5 py-0.5 rounded-none text-xs font-bold bg-[#c6ff00] text-[#0a0a0a] leading-none">
            {count}
          </span>
        </button>
      )}

      <AnimatePresence>
        {isOpen && (
          <motion.aside
            initial={{ x: '100%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 35 }}
            className="fixed right-0 top-0 bottom-0 z-40 w-80 max-w-[88vw] bg-[#141414] border-l border-[var(--faint)] flex flex-col shadow-none select-none text-left"
          >
            <div className="h-14 px-4 border-b border-[var(--faint)] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-none bg-black/40 border border-[var(--faint)] flex items-center justify-center text-[#c6ff00] shrink-0">
                  <Layers size={14} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-mono text-xs uppercase tracking-[0.14em] text-[#f1f1ec] truncate">
                      Sheet History
                    </h2>
                    <span className="font-mono text-xs text-[#c6ff00] font-bold">
                      ({count})
                    </span>
                  </div>
                  <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] leading-tight truncate">
                    Saved on this device
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {count > 0 &&
                  (confirmClear ? (
                    <div className="flex items-center gap-1 bg-[#0a0a0a] border border-[#ff4d3d] px-1.5 py-0.5">
                      <button
                        onClick={() => {
                          clearSheetHistory();
                          setConfirmClear(false);
                        }}
                        className="px-1.5 py-0.5 bg-[#ff4d3d] text-[#0a0a0a] font-mono text-xs font-bold uppercase cursor-pointer"
                      >
                        Clear
                      </button>
                      <button
                        onClick={() => setConfirmClear(false)}
                        className="px-1.5 py-0.5 text-[var(--on-surface-variant)] hover:text-[#f1f1ec] font-mono text-xs uppercase cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmClear(true)}
                      className="p-1.5 text-[var(--on-surface-variant)] hover:text-[#ff4d3d] transition-colors cursor-pointer"
                      title="Clear history"
                    >
                      <Trash2 size={14} />
                    </button>
                  ))}
                <button
                  onClick={() => {
                    setConfirmClear(false);
                    setIsOpen(false);
                  }}
                  className="p-1.5 text-[var(--on-surface-variant)] hover:text-[#f1f1ec] transition-colors cursor-pointer"
                  title="Collapse panel"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {count === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4 py-12 gap-3 text-[var(--on-surface-variant)]">
                  <div className="w-12 h-12 rounded-none bg-black/40 border border-[var(--faint)] flex items-center justify-center text-[var(--on-surface-variant)]">
                    <Layers size={20} />
                  </div>
                  <div>
                    <p className="font-mono text-xs uppercase tracking-wider text-[#f1f1ec] mb-1">
                      No sheets saved yet
                    </p>
                    <p className="font-mono text-xs uppercase text-[var(--on-surface-variant)] leading-relaxed max-w-[200px] whitespace-normal break-words">
                      Complete sticker sheets will automatically appear here for
                      reprinting or downloading.
                    </p>
                  </div>
                </div>
              ) : (
                sheetHistory.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="group rounded-none dm-panel border border-[var(--faint)] bg-[#141414] p-3 flex gap-3 shadow-none overflow-hidden"
                  >
                    <div
                      onClick={() => setZoomedItem(item)}
                      className="relative w-16 max-w-[64px] shrink-0 aspect-[1216/2128] bg-[#0a0a0a] rounded-none overflow-hidden border border-[var(--faint)] flex items-center justify-center cursor-pointer group-hover:border-[#c6ff00] transition-colors"
                      title="Click to zoom preview"
                    >
                      <img
                        src={item.sheetUrl}
                        alt={item.title || `Sheet #${idx + 1}`}
                        loading="lazy"
                        className="w-full h-full object-contain pointer-events-none"
                      />
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity flex items-center justify-center text-[#f1f1ec]">
                        <Maximize2 size={12} />
                      </div>
                    </div>

                    <div className="flex-1 flex flex-col justify-between min-w-0">
                      <div>
                        <span className="font-mono text-xs uppercase tracking-wider text-[#f1f1ec] truncate block">
                          {item.title || `Sheet #${count - idx}`}
                        </span>
                        <div className="flex items-center justify-between text-xs text-[var(--on-surface-variant)] font-mono uppercase mt-0.5">
                          <span className="flex items-center gap-1">
                            <Clock size={10} />
                            {formatTimestamp(item.createdAt)}
                          </span>
                          <span>1216×2128</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--faint)] mt-2">
                        <button
                          onClick={() => handleLoadForPrint(item)}
                          className="btn-primary flex-1 min-h-[36px] !h-auto !text-xs font-mono py-1.5 px-2"
                          title="Load this sheet into the booth print screen"
                        >
                          <span className="btn-primary-inner gap-1">
                            <Printer size={11} />
                            <span>Print</span>
                          </span>
                        </button>
                        <button
                          onClick={(e) => handleDownload(item, e)}
                          className="btn-secondary min-h-[36px] !h-auto !text-xs font-mono gap-1 py-1.5 px-2"
                          title="Download 1216x2128 PNG to device"
                        >
                          <Download size={11} />
                          <span>Save</span>
                        </button>
                        <button
                          onClick={() => {
                            deleteSheetFromHistory(item.id);
                            setConfirmClear(false);
                          }}
                          className="p-1.5 text-[var(--on-surface-variant)] hover:text-[#ff4d3d] transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0"
                          title="Remove from history"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {zoomedItem && (
          <div
            onClick={() => setZoomedItem(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 dm-modal-overlay"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-lg w-full max-h-[90vh] dm-panel rounded-none border border-[var(--faint)] bg-[#141414] p-4 flex flex-col gap-3 overflow-hidden shadow-none"
            >
              <div className="flex items-center justify-between border-b border-[var(--faint)] pb-2.5">
                <div>
                  <h3 className="font-display uppercase text-lg text-[#f1f1ec]">
                    {zoomedItem.title || 'Sticker Sheet'}
                  </h3>
                  <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] whitespace-normal break-words">
                    1216 × 2128 px print-ready sheet
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setZoomedItem(null)}
                  aria-label="Close"
                  title="Close"
                  className="w-7 h-7 flex items-center justify-center border border-[var(--faint)] bg-[#0a0a0a] text-[var(--on-surface-variant)] hover:text-[#c6ff00] hover:border-[#c6ff00] transition-colors cursor-pointer shrink-0"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="flex-1 overflow-auto flex items-center justify-center max-h-[65vh] bg-[#0a0a0a] rounded-none p-2 border border-[var(--faint)]">
                <img
                  src={zoomedItem.sheetUrl}
                  alt="Full print sheet preview"
                  className="max-h-[60vh] object-contain rounded-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--faint)]">
                <button
                  onClick={() => handleDownload(zoomedItem)}
                  className="btn-secondary !h-9 !px-3.5 !text-xs font-mono gap-1.5"
                >
                  <Download size={14} />
                  <span>Download PNG</span>
                </button>
                <button
                  onClick={() => {
                    handleLoadForPrint(zoomedItem);
                    setZoomedItem(null);
                  }}
                  className="btn-primary !h-9 !px-3.5 !text-xs font-mono"
                >
                  <span className="btn-primary-inner gap-1.5">
                    <Printer size={14} />
                    <span>Print This Sheet</span>
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
