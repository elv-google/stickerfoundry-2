import React, { useId } from 'react';
import { useAppContext } from '../contexts/AppContext';
import {
  getEffectiveBoothMode,
  useBooth,
} from '../contexts/BoothAuthContext';
import { trackMetric } from '../services/analytics';

export function GeminiBadge({ boothId }: { boothId?: string | null } = {}) {
  const gradId = useId();

  return (
    <div>
      <a
        href="https://gemini.google.com/?utm_source=sticker-foundry&utm_medium=footer-badge"
        target="_blank"
        rel="noopener"
        onClick={() => trackMetric('badge_click_gemini', boothId)}
        className="group pointer-events-auto select-none flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-zinc-950/90 hover:bg-zinc-900 border border-white/10 hover:border-white/20 shadow-[0_4px_20px_rgba(0,0,0,0.5)] backdrop-blur-md text-[11px] sm:text-xs whitespace-nowrap text-white/70 hover:text-white transition-all duration-200"
      >
        <svg
          className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:scale-110"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 0C12 6.627 6.627 12 0 12C6.627 12 12 17.373 12 24C12 17.373 17.373 12 24 12C17.373 12 12 6.627 12 0Z"
            fill={`url(#${gradId})`}
          />
          <defs>
            <linearGradient
              id={gradId}
              x1="0"
              y1="0"
              x2="24"
              y2="24"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#9168C0" />
              <stop offset="0.5" stopColor="#5684D1" />
              <stop offset="1" stopColor="#1BA1E3" />
            </linearGradient>
          </defs>
        </svg>
        <span className="tracking-tight">
          Powered by{' '}
          <span className="hidden sm:inline font-semibold text-white">
            Google{' '}
          </span>
          <span className="font-semibold text-white">Gemini</span>
        </span>
      </a>
    </div>
  );
}

export function AiStudioBadge({ boothId }: { boothId?: string | null } = {}) {
  const baseId = useId();
  const topId = `${baseId}-top`;
  const botId = `${baseId}-bottom`;

  return (
    <div>
      <a
        href="https://aistudio.google.com/?utm_source=sticker-foundry&utm_medium=footer-badge"
        target="_blank"
        rel="noopener"
        onClick={() => trackMetric('badge_click_aistudio', boothId)}
        className="group pointer-events-auto select-none flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-zinc-950/90 hover:bg-zinc-900 border border-white/10 hover:border-white/20 shadow-[0_4px_20px_rgba(0,0,0,0.5)] backdrop-blur-md text-[11px] sm:text-xs whitespace-nowrap text-white/70 hover:text-white transition-all duration-200"
      >
        <svg
          className="w-3.5 sm:w-4 h-3.5 sm:h-4 shrink-0 transition-transform group-hover:scale-110"
          viewBox="0 0 100 100"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={topId} x1="15%" y1="35%" x2="85%" y2="20%">
              <stop offset="0%" stopColor="#00BA56" />
              <stop offset="42%" stopColor="#00A288" />
              <stop offset="100%" stopColor="#2878F0" />
            </linearGradient>
            <linearGradient id={botId} x1="15%" y1="80%" x2="85%" y2="70%">
              <stop offset="0%" stopColor="#2878F0" />
              <stop offset="46%" stopColor="#3D82F5" />
              <stop offset="68%" stopColor="#FABB05" />
              <stop offset="100%" stopColor="#EA4335" />
            </linearGradient>
          </defs>
          <path
            d="M 31.5 11.0 L 76.5 11.0 A 12.5 12.5 0 0 1 80.81 35.23 L 38.57 50.74 A 20.5 20.5 0 1 1 31.5 11.0 Z"
            fill={`url(#${topId})`}
          />
          <path
            d="M 68.5 89.0 L 23.5 89.0 A 12.5 12.5 0 0 1 19.19 64.77 L 61.43 49.26 A 20.5 20.5 0 1 1 68.5 89.0 Z"
            fill={`url(#${botId})`}
          />
        </svg>
        <span className="tracking-tight">
          Vibe coded on{' '}
          <span className="hidden sm:inline font-semibold text-white group-hover:text-amber-300 transition-colors">
            Google{' '}
          </span>
          <span className="font-semibold text-white group-hover:text-amber-300 transition-colors">
            AI Studio
          </span>
        </span>
      </a>
    </div>
  );
}

export function FooterBadges({ variant }: { variant: 'fixed' | 'inline' }) {
  const { appState } = useAppContext();
  const { booth, boothId } = useBooth();
  const mode = getEffectiveBoothMode(booth);
  const aboveTicker =
    (appState === 'WELCOME' || appState === 'UPLOAD') && mode === 'normal';

  if (variant !== 'fixed') return null;

  return (
    <div
      className={`flex fixed left-3 right-3 z-40 pointer-events-none items-center justify-between gap-2 ${
        aboveTicker
          ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+34px)] sm:bottom-[calc(env(safe-area-inset-bottom,0px)+42px)]'
          : 'bottom-[max(env(safe-area-inset-bottom,8px),8px)] sm:bottom-[max(env(safe-area-inset-bottom,12px),12px)]'
      }`}
    >
      <GeminiBadge boothId={boothId} />
      <AiStudioBadge boothId={boothId} />
    </div>
  );
}

export function GridBackground() {
  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      aria-hidden="true"
      style={{ backgroundColor: '#0a0a0a' }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(var(--hair) 1px, transparent 1px),
            linear-gradient(90deg, var(--hair) 1px, transparent 1px)
          `,
          backgroundSize: '100% 25%, 12.5% 100%',
          backgroundPosition: '0 0, 0 0',
          opacity: 0.55,
          maskImage: 'linear-gradient(180deg, #000000 30%, transparent 92%)',
          WebkitMaskImage:
            'linear-gradient(180deg, #000000 30%, transparent 92%)',
        }}
      />
    </div>
  );
}
