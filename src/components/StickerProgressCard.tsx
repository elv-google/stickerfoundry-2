import React, { useRef } from 'react';
import { motion } from 'motion/react';
import { Sparkles, TriangleAlert } from 'lucide-react';
import { StickerProgressRow } from '../types';
import { ParticleOrb } from './ParticleOrb';

function CompletedPlaceholder() {
  return (
    <motion.div
      initial={{ scale: 0.5, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="p-3 bg-blue-500/10 rounded-full border border-blue-500/20"
    >
      <Sparkles className="w-8 h-8 text-blue-400" />
    </motion.div>
  );
}

function renderCardBody(
  row: StickerProgressRow,
  cardRef: React.RefObject<HTMLDivElement | null>
) {
  switch (row.status) {
    case 'completed':
      return row.stickerUrl ? (
        <motion.img
          src={row.stickerUrl}
          alt={row.theme || 'Sticker'}
          initial={{ opacity: 0, scale: 0.4, rotate: -10 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
          className="w-full h-full object-contain p-3 relative z-10 filter drop-shadow-[0_10px_10px_rgba(0,0,0,0.4)]"
        />
      ) : (
        <CompletedPlaceholder />
      );
    case 'refining':
      return (
        <div className="flex flex-col items-center justify-center gap-1 p-2">
          <ParticleOrb variant="refining" size={80} containerRef={cardRef} />
          <span className="text-xs font-medium text-white/95 tracking-wide">
            Polishing...
          </span>
        </div>
      );
    case 'processing':
      return (
        <div className="flex flex-col items-center justify-center gap-1 p-2">
          <ParticleOrb variant="processing" size={80} containerRef={cardRef} />
          <span className="text-xs font-black text-blue-300/90 tracking-widest uppercase text-center px-1 animate-pulse z-10">
            Crafting...
          </span>
        </div>
      );
    case 'retrying':
      return (
        <div className="flex flex-col items-center justify-center gap-1 p-2">
          <ParticleOrb variant="retrying" size={80} containerRef={cardRef} />
          <span className="text-xs font-medium text-amber-300/90 text-center tracking-wide leading-snug">
            Still working...
          </span>
        </div>
      );
    case 'error':
      return (
        <div className="flex flex-col items-center justify-center gap-2 px-3 py-2">
          <div className="p-2.5 bg-red-500/10 rounded-full border border-red-500/20">
            <TriangleAlert className="w-7 h-7 text-red-400" />
          </div>
          <span className="text-xs font-black text-red-400 tracking-wide leading-tight text-center">
            Failed
          </span>
          <span className="text-xs text-white/50 text-center line-clamp-2 break-words font-mono mt-0.5 max-w-[120px] whitespace-normal">
            {row.error || 'Unknown error'}
          </span>
        </div>
      );
    default:
      return (
        <div className="flex flex-col items-center justify-center gap-1 p-2">
          <ParticleOrb variant="staging" size={80} containerRef={cardRef} />
          <span className="text-xs font-medium text-white/30 tracking-wide">
            {row.progressText || 'Staging...'}
          </span>
        </div>
      );
  }
}

interface StickerProgressCardProps {
  row: StickerProgressRow;
  displayIndex?: number;
  className?: string;
}

export function StickerProgressCard({
  row,
  displayIndex,
  className = '',
}: StickerProgressCardProps) {
  const indexLabel = displayIndex ?? row.id;
  const cardRef = useRef<HTMLDivElement>(null);
  const borderClass =
    row.status === 'error'
      ? 'border-[#ff4d3d] bg-[#141414]'
      : 'border-[var(--faint)] bg-[#141414]';

  return (
    <motion.div
      ref={cardRef}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`relative aspect-square rounded-none overflow-hidden border flex items-center justify-center transition-all bg-[#141414] ${borderClass} ${className}`}
    >
      {indexLabel > 0 && (
        <div className="absolute top-2 left-2 w-5 h-5 rounded-none flex items-center justify-center text-xs font-mono font-bold z-20 transition-all bg-[#141414] text-[var(--on-surface-variant)] border border-[var(--faint)]">
          {indexLabel}
        </div>
      )}
      <div className="w-full h-full flex items-center justify-center relative bg-black/40">
        {renderCardBody(row, cardRef)}
      </div>
    </motion.div>
  );
}
