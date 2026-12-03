import React, { useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, RefreshCw } from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import { normalizeSlipCode, useBooth } from '../contexts/BoothAuthContext';
import { dbGet } from '../services/firebase';
import { scrollFieldIntoView } from '../utils/helpers';

interface SlipCodeInputProps {
  onEnter?: () => void;
  label?: string;
  onChange?: () => void;
}

export function SlipCodeInput({
  onEnter,
  label,
  onChange,
}: SlipCodeInputProps) {
  const { slipCode, setSlipCode, codeError, setCodeError } = useAppContext();
  const { boothId } = useBooth();

  const [checkState, setCheckState] = useState<
    'idle' | 'checking' | 'valid' | 'bad' | 'error'
  >('idle');
  const seqRef = useRef(0);

  const normalized = normalizeSlipCode(slipCode);
  const hasForbiddenChars = /[O0I1L]/.test(normalized);
  const isCompleteValidFormat =
    normalized.length === 8 &&
    /^[A-Z0-9]{8}$/.test(normalized) &&
    !hasForbiddenChars;

  useEffect(() => {
    if (!isCompleteValidFormat || !boothId) {
      setCheckState('idle');
      return;
    }

    const timer = setTimeout(async () => {
      const seq = ++seqRef.current;
      setCheckState('checking');
      try {
        const entry = await dbGet<{ used?: boolean; unlimited?: boolean }>(
          `codes/${boothId}/${normalized}`
        );
        if (seq !== seqRef.current) return;

        if (entry === null) {
          setCheckState('bad');
          setCodeError(
            'This code is not valid. Check the slip you were given.'
          );
        } else if (entry?.used === true && entry?.unlimited !== true) {
          setCheckState('bad');
          setCodeError('This code has already been used.');
        } else {
          setCheckState('valid');
        }
      } catch {
        if (seq !== seqRef.current) return;
        setCheckState('error');
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [normalized, isCompleteValidFormat, boothId, setCodeError]);

  return (
    <div className="w-full flex flex-col gap-1 text-left">
      {label && (
        <div className="mb-0.5 px-1">
          <label
            htmlFor="slip-code-input"
            className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)]"
          >
            {label}
          </label>
        </div>
      )}

      <div className="relative flex items-center w-full">
        <input
          id="slip-code-input"
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={12}
          value={slipCode}
          onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
          onChange={(e) => {
            onChange?.();
            setCodeError(null);
            setCheckState('idle');
            const raw = e.target.value
              .replace(/[\s\-_]/g, '')
              .toUpperCase()
              .slice(0, 8);
            const formatted =
              raw.length > 4 ? `${raw.slice(0, 4)} ${raw.slice(4)}` : raw;
            setSlipCode(formatted);
            if (raw.length === 8 && /[O0I1L]/.test(raw)) {
              setCodeError(
                'Code contains invalid characters (O, 0, I, 1, and L are never used). Check your slip.'
              );
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onEnter?.();
            }
          }}
          placeholder="K7M2 9PX4"
          className={`w-full py-3 sm:py-3.5 px-3 sm:px-4 rounded-none bg-transparent border-0 border-b text-center font-mono text-xl sm:text-2xl tracking-[0.2em] sm:tracking-[0.25em] font-bold text-[#f1f1ec] placeholder:text-[var(--on-surface-variant)] outline-none transition-all ${
            codeError
              ? 'border-b-2 border-b-[#ff4d3d]'
              : checkState === 'valid' && !codeError
              ? 'border-b-2 border-b-[#c6ff00]'
              : 'border-b border-b-[var(--faint)] focus:border-b-2 focus:border-b-[#c6ff00]'
          }`}
        />

        {checkState === 'checking' && (
          <span className="absolute right-3 sm:right-3.5 text-[var(--on-surface-variant)] flex items-center pointer-events-none">
            <RefreshCw size={16} className="animate-spin" />
          </span>
        )}

        {checkState === 'valid' && !codeError && (
          <span className="absolute right-3 sm:right-3.5 text-[#c6ff00] flex items-center pointer-events-none">
            <CircleCheck size={18} />
          </span>
        )}
      </div>

      {codeError && (
        <p className="font-mono text-xs uppercase tracking-wider text-[#ff4d3d] flex items-center gap-1.5 pt-0.5 whitespace-normal break-words">
          <CircleAlert size={13} className="shrink-0 text-[#ff4d3d]" />
          <span>{codeError}</span>
        </p>
      )}

      {!codeError && !isCompleteValidFormat && (
        <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] whitespace-normal break-words">
          Enter the 8 characters from your paper slip (e.g. K7M2 9PX4). O, 0, I,
          1, and L are never used.
        </p>
      )}
    </div>
  );
}
