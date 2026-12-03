import React, { useEffect, useState } from 'react';

let wordmarkAnimatedOnce = false;

interface BrandWordmarkProps {
  className?: string;
  sizeClassName?: string;
}

export function BrandWordmark({
  className = '',
  sizeClassName = 'text-xl sm:text-2xl',
}: BrandWordmarkProps) {
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || wordmarkAnimatedOnce) return;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAnimate(true);
    }
    wordmarkAnimatedOnce = true;
  }, []);

  const gtechChars = 'gTech'.split('');
  const stickerChars = 'STICKER'.split('');
  const foundryChars = 'FOUNDRY'.split('');
  let charIdx = 0;

  return (
    <span
      className={`inline-flex items-center gap-[0.28em] font-display select-none tracking-normal text-[#f1f1ec] ${sizeClassName} ${className}`}
      aria-label="gTech STICKER FOUNDRY"
    >
      <span className="inline-flex overflow-hidden font-sans font-black normal-case tracking-tight text-[#c6ff00]">
        {gtechChars.map((ch, idx) => {
          const delay = charIdx++ * 0.04;
          return (
            <span
              key={`b-${idx}`}
              className="inline-block"
              style={
                animate
                  ? {
                      animation: `letter-rise 0.8s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s both`,
                    }
                  : undefined
              }
            >
              {ch}
            </span>
          );
        })}
      </span>
      <span className="inline-flex overflow-hidden">
        {stickerChars.map((ch, idx) => {
          const delay = charIdx++ * 0.04;
          return (
            <span
              key={`w1-${idx}`}
              className="inline-block"
              style={
                animate
                  ? {
                      animation: `letter-rise 0.8s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s both`,
                    }
                  : undefined
              }
            >
              {ch}
            </span>
          );
        })}
      </span>
      <span className="inline-flex overflow-hidden">
        {foundryChars.map((ch, idx) => {
          const delay = charIdx++ * 0.04;
          const isAccent = ch === 'O';
          return (
            <span
              key={`w2-${idx}`}
              className={`inline-block ${isAccent ? 'text-[#c6ff00]' : ''}`}
              style={
                animate
                  ? {
                      animation: `letter-rise 0.8s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s both`,
                    }
                  : undefined
              }
            >
              {ch}
            </span>
          );
        })}
      </span>
    </span>
  );
}
