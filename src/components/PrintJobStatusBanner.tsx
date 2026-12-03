import React from 'react';
import { motion } from 'motion/react';
import {
  CircleAlert,
  CircleCheck,
  Clock,
  Printer,
  RefreshCw,
  Send,
  TriangleAlert,
  X,
} from 'lucide-react';
import { PrintJob } from '../types';

const PROGRESS_STEPS = [
  { key: 'sent', label: 'Sent' },
  { key: 'queued', label: 'Queued' },
  { key: 'printing', label: 'Printing' },
  { key: 'printed', label: 'Printed' },
];

interface PrintJobStatusBannerProps {
  job: PrintJob | null;
  isSending?: boolean;
  isSendingLong?: boolean;
  errorMessage?: string | null;
  boothName?: string;
  guestName?: string;
  onDismiss?: () => void;
  onDismissError?: () => void;
  onRetry?: () => void;
  retryLabel?: string;
}

export function PrintJobStatusBanner({
  job,
  isSending = false,
  isSendingLong = false,
  errorMessage = null,
  boothName,
  guestName,
  onDismiss,
  onDismissError,
  onRetry,
  retryLabel,
}: PrintJobStatusBannerProps) {
  if (isSending) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        role="status"
        aria-live="polite"
        className="w-full rounded-none p-4 bg-[#141414] border-2 border-[#c6ff00] text-[#f1f1ec] relative overflow-hidden text-left shadow-[0_0_24px_rgba(198,255,0,0.12)]"
      >
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-none bg-black/60 border border-[#c6ff00] shrink-0 mt-0.5">
            <RefreshCw size={20} className="animate-spin text-[#c6ff00]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-mono uppercase tracking-wider text-xs sm:text-sm font-bold text-[#c6ff00] flex items-center gap-2">
              <span>
                {isSendingLong
                  ? 'Still sending to booth…'
                  : 'Sending sheet to printer…'}
              </span>
            </div>
            <p className="mt-1 font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] leading-relaxed">
              {isSendingLong
                ? 'Upload is taking a little longer than usual — please keep this page open.'
                : `Transmitting high-resolution sticker sheet${
                    boothName ? ` to ${boothName}` : ''
                  }${guestName ? ` for ${guestName}` : ''}…`}
            </p>
            <div className="mt-3 w-full h-1.5 bg-black/60 border border-[var(--faint)] overflow-hidden">
              <div className="h-full w-1/2 bg-[#c6ff00] animate-pulse" />
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  if (errorMessage) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        role="alert"
        aria-live="assertive"
        className="w-full rounded-none p-4 bg-[#141414] border-2 border-[#ff4d3d] text-[#f1f1ec] relative overflow-hidden text-left shadow-[0_0_24px_rgba(255,77,61,0.14)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="p-2 rounded-none bg-[#ff4d3d]/15 border border-[#ff4d3d] shrink-0 mt-0.5">
              <CircleAlert size={20} className="text-[#ff4d3d]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-mono uppercase tracking-wider text-xs font-bold text-[#ff4d3d]">
                Could not send to printer
              </div>
              <div className="mt-1 font-mono text-sm sm:text-base font-bold text-[#f1f1ec] leading-snug whitespace-normal break-words">
                {errorMessage}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="btn-primary !py-1.5 !px-3.5 !text-xs font-mono !font-bold flex items-center gap-1.5"
              >
                <RefreshCw size={12} className="text-[#0a0a0a] shrink-0" />
                <span>{retryLabel || 'Try Again'}</span>
              </button>
            )}
            {(onDismissError || onDismiss) && (
              <button
                type="button"
                onClick={onDismissError || onDismiss}
                aria-label="Dismiss error"
                title="Dismiss error"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 shrink-0 border border-[var(--faint)] text-xs font-mono uppercase tracking-wider text-[var(--on-surface-variant)] hover:text-[#f1f1ec] rounded-none transition-colors cursor-pointer"
              >
                <X size={14} />
                <span>Dismiss</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>
    );
  }

  if (!job) return null;

  const meta = (() => {
    switch (job.status) {
      case 'submitted':
      case 'claimed':
        return {
          title: 'Sent to the booth',
          subtitle: 'Waiting for the booth printer to pick up your sheet…',
          icon: <Send size={20} className="text-[#c6ff00] animate-pulse" />,
          colorClass:
            'bg-[#141414] border-2 border-[#c6ff00]/80 text-[#f1f1ec]',
          accentText: 'text-[#c6ff00]',
          stepIndex: 0,
          canRetry: false,
          isCelebration: false,
        };
      case 'queued':
        return {
          title:
            typeof job.position === 'number'
              ? `Queued · #${job.position} in line`
              : 'Queued for printing',
          subtitle:
            'Your sheet is in line at the booth and will print automatically.',
          icon: <Clock size={20} className="text-amber-400" />,
          colorClass:
            'bg-[#141414] border-2 border-amber-400/80 text-[#f1f1ec]',
          accentText: 'text-amber-300',
          stepIndex: 1,
          canRetry: false,
          isCelebration: false,
        };
      case 'printing':
        return {
          title: 'Printing now',
          subtitle: 'Your sticker sheet is on the printer right now!',
          icon: <Printer size={20} className="text-[#c6ff00] animate-pulse" />,
          colorClass:
            'bg-[#141414] border-2 border-[#c6ff00] text-[#f1f1ec] shadow-[0_0_24px_rgba(198,255,0,0.16)]',
          accentText: 'text-[#c6ff00]',
          stepIndex: 2,
          canRetry: false,
          isCelebration: false,
        };
      case 'printed':
        return {
          title: 'Printed — collect your sheet at the booth',
          subtitle: job.title
            ? `Ready for pickup (${job.title})`
            : 'Head over to the booth printer to pick up your stickers.',
          icon: <CircleCheck size={22} className="text-[#c6ff00]" />,
          colorClass:
            'bg-[#141414] border-2 border-[#c6ff00] text-[#f1f1ec] shadow-[0_0_24px_rgba(198,255,0,0.16)]',
          accentText: 'text-[#c6ff00]',
          isCelebration: true,
          stepIndex: 3,
          canRetry: false,
        };
      case 'needs_attention':
        return {
          title: 'Printer needs attention — your sheet is saved',
          subtitle:
            'Booth staff are checking the printer. Your sheet stays in line — do not send it again.',
          icon: <TriangleAlert size={20} className="text-amber-400" />,
          colorClass: 'bg-[#141414] border-2 border-amber-400 text-[#f1f1ec]',
          accentText: 'text-amber-300',
          stepIndex: 2,
          canRetry: false,
          isCelebration: false,
        };
      case 'rejected':
        return {
          title: 'Sheet was refused by the booth',
          subtitle: job.message
            ? undefined
            : 'The booth could not print this sheet. You can retry or check with booth staff.',
          icon: <CircleAlert size={20} className="text-[#ff4d3d]" />,
          colorClass:
            'bg-[#141414] border-2 border-[#ff4d3d] text-[#f1f1ec] shadow-[0_0_24px_rgba(255,77,61,0.16)]',
          accentText: 'text-[#ff4d3d]',
          canRetry: true,
          stepIndex: -1,
          isCelebration: false,
        };
      case 'cancelled':
        return {
          title: 'Print cancelled',
          subtitle: job.message
            ? undefined
            : 'This print job was cancelled.',
          icon: (
            <CircleAlert
              size={20}
              className="text-[var(--on-surface-variant)]"
            />
          ),
          colorClass:
            'bg-[#141414] border border-[var(--faint)] text-[var(--on-surface-variant)]',
          accentText: 'text-[var(--on-surface-variant)]',
          canRetry: true,
          stepIndex: -1,
          isCelebration: false,
        };
      default:
        return {
          title: `Status: ${job.status}`,
          subtitle: undefined,
          icon: <Printer size={20} className="text-[#f1f1ec]" />,
          colorClass:
            'bg-[#141414] border border-[var(--faint)] text-[#f1f1ec]',
          accentText: 'text-[#f1f1ec]',
          stepIndex: 0,
          canRetry: false,
          isCelebration: false,
        };
    }
  })();

  const showProgressBar = meta.stepIndex >= 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      role={job.status === 'rejected' ? 'alert' : 'status'}
      aria-live={job.status === 'rejected' ? 'assertive' : 'polite'}
      className={`w-full rounded-none p-4 bg-[#141414] relative overflow-hidden transition-all text-left ${meta.colorClass}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div
            className={`p-2 rounded-none shrink-0 mt-0.5 border ${
              job.status === 'rejected'
                ? 'bg-[#ff4d3d]/15 border-[#ff4d3d]'
                : 'bg-black/50 border-[var(--faint)]'
            }`}
          >
            {meta.icon}
          </div>
          <div className="min-w-0 flex-1">
            <div
              className={`font-mono uppercase tracking-wider text-xs sm:text-sm font-bold flex items-center gap-2 whitespace-normal break-words ${meta.accentText}`}
            >
              <span>{meta.title}</span>
              {meta.isCelebration && <span className="text-base">🎉</span>}
            </div>
            {job.message ? (
              <div className="mt-1.5 font-mono text-sm sm:text-lg font-bold tracking-wide leading-snug whitespace-normal break-words text-[#f1f1ec]">
                {job.message}
              </div>
            ) : meta.subtitle ? (
              <p className="mt-1 font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] leading-relaxed whitespace-normal break-words">
                {meta.subtitle}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          {meta.canRetry && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="btn-primary !py-1.5 !px-3.5 !text-xs font-mono !font-bold flex items-center gap-1.5"
            >
              <RefreshCw size={12} className="text-[#0a0a0a] shrink-0" />
              <span>{retryLabel || 'Retry Print'}</span>
            </button>
          )}
          {onDismiss &&
            (job.status === 'printed' ||
              job.status === 'rejected' ||
              job.status === 'cancelled') && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss this message"
                title="Dismiss this message"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 shrink-0 border border-[var(--faint)] text-xs font-mono uppercase tracking-wider text-[var(--on-surface-variant)] hover:text-[#f1f1ec] rounded-none transition-colors cursor-pointer"
              >
                <X size={14} />
                <span>Dismiss</span>
              </button>
            )}
        </div>
      </div>

      {showProgressBar && (
        <div className="mt-3.5 pt-3 border-t border-[var(--faint)] grid grid-cols-4 gap-1.5">
          {PROGRESS_STEPS.map((step, idx) => {
            const done = idx < meta.stepIndex || job.status === 'printed';
            const current = idx === meta.stepIndex && job.status !== 'printed';
            return (
              <div key={step.key} className="flex flex-col gap-1">
                <div
                  className={`h-1.5 w-full transition-colors ${
                    done
                      ? 'bg-[#c6ff00]'
                      : current
                      ? 'bg-[#c6ff00] animate-pulse'
                      : 'bg-white/10'
                  }`}
                />
                <span
                  className={`font-mono text-[10px] uppercase tracking-wider truncate ${
                    done || current
                      ? 'text-[#c6ff00] font-bold'
                      : 'text-[var(--on-surface-variant)] opacity-60'
                  }`}
                >
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
