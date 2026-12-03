import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, CircleAlert, Copy, RefreshCw } from 'lucide-react';
import { BOOTH_ID_REGEX, useBooth } from '../contexts/BoothAuthContext';
import { trackMetric } from '../services/analytics';
import { firebaseConfig, rtdbBaseUrl } from '../services/firebase';
import { scrollFieldIntoView } from '../utils/helpers';
import { FooterBadges } from './FooterBadges';
import { Header } from './Header';

const SHEET_RULES_LIST = [
  'A PNG, exactly 1216 x 2128 pixels, with a transparent background. Draw it on a canvas of that size and export with canvas.toDataURL("image/png"). Never JPEG.',
  'Several stickers per sheet. Each sticker fully opaque with a white outline about 30 px wide around it.',
  "The cut follows every pixel that is at least half opaque. Soft, anti-aliased edges are fine; anything fainter isn't cut around.",
  'The outline is part of the sticker: spacing, distance from the edges and sticker size are all measured on everything at least half opaque, outline included.',
  "Every sticker at least 40 px away from all four edges of the sheet, at least 40 px away from every other sticker, and at least 180 px across on its longest side (the booth's own minimum is 10 mm, about 120 px), with no part thinner than 1 mm (about 12 px).",
  'Holes smaller than about 5 mm across (20 mm², about 60 px) are left in, not cut out.',
  'No stray dots: every speck at least half opaque becomes its own tiny cut piece, and a sheet with more than 200 pieces is turned away.',
  'The PNG file may be at most 7 MB (7 x 1024 x 1024 = 7340032 bytes).',
  'Not empty.',
];

function getPublicFirebaseJson(): string {
  const keys = [
    'apiKey',
    'authDomain',
    'databaseURL',
    'projectId',
    'appId',
  ] as const;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    out[k] =
      typeof firebaseConfig[k] === 'string'
        ? firebaseConfig[k]
        : firebaseConfig[k] ?? '';
  }
  return JSON.stringify(out, null, 2);
}

const SLIP_CODE_DESC =
  'a slip code: 8 characters, A-Z and 0-9, never O, 0, I, 1 or L, printed on a paper slip the booth team hands out. One slip prints one sheet.';
const OPEN_ACCESS_DESC = 'nothing (no code needed)';

function buildVibeCodingPrompt(
  boothId: string,
  access: 'codes' | 'open'
): string {
  const fbJson = getPublicFirebaseJson();
  const guestNeeds = access === 'codes' ? SLIP_CODE_DESC : OPEN_ACCESS_DESC;
  const rulesFormatted = SHEET_RULES_LIST.map((r) => `- ${r}`).join('\n');

  if (access === 'codes') {
    return [
      'Build a web app where a person makes stickers and sends a printed sheet of them to a sticker booth. What my app should do: [DESCRIBE YOUR APP HERE]',
      '',
      'BOOTH',
      `- Booth ID: ${boothId}`,
      `- The guest needs: ${guestNeeds}`,
      '',
      'FIREBASE (public settings, use exactly as given)',
      fbJson,
      'Sign in with the Firebase Auth JS SDK (signInAnonymously, auth only); before each request, get the ID token with `await auth.currentUser.getIdToken()` (it renews itself) and use it as <ID token>. Do not add Google sign-in: it will not work from this app. For everything else, use plain fetch, never the Firestore or Realtime Database SDKs.',
      '',
      'SENDING A SHEET (do exactly this)',
      `1. Read the booth: GET ${rtdbBaseUrl}/booths/${boothId}.json. If paused is true, tell the guest the booth is paused and stop. Keep its eventId.`,
      `2. If a code is needed: ask the guest for it, make it uppercase, remove spaces and dashes, check it is 8 characters. Check the code with GET ${rtdbBaseUrl}/codes/${boothId}/{CODE}.json?auth=<ID token>. If it is null (not found) or used is true (already used), do not send; tell the guest.`,
      '3. Make a jobId of 20 random letters (upper- and lower-case may be mixed) and digits. The PNG file may be at most 7 MB (7340032 bytes).',
      `4. In ONE request: PATCH ${rtdbBaseUrl}/.json?auth=<ID token>&print=silent with body:`,
      JSON.stringify(
        {
          [`jobs/${boothId}/{jobId}`]: {
            uid: '<auth.currentUser.uid>',
            title: "<guest name, max 60, 'Guest' if empty>",
            eventId: '<from the booth>',
            status: 'submitted',
            bytes: 123456,
            createdAt: { '.sv': 'timestamp' },
            updatedAt: { '.sv': 'timestamp' },
            code: '<normalised slip code>',
          },
          [`sheets/${boothId}/{jobId}`]:
            '<the PNG as base64 WITHOUT data:image/png;base64, prefix>',
          [`queue/${boothId}/{jobId}`]: { '.sv': 'timestamp' },
        },
        null,
        2
      ),
      'With print=silent, a successful PATCH answers 204 No Content with an empty body: do not read it as JSON. Errors still come back with their status and an error message.',
      `"bytes" is a number (the PNG file's size in bytes), not text.`,
      'If the PATCH answers 401, the booth refused the sheet (it was paused or changed): read the booth again (step 1) and tell the guest. Do not resend automatically.',
      `5. Watch the job: GET ${rtdbBaseUrl}/jobs/${boothId}/{jobId}.json?auth=<ID token> every 3 seconds and show the guest its status: submitted or claimed = waiting; queued = in line (show position if present); printing; printed = "Collect your sheet at the booth"; rejected = show the message field; needs_attention = show the message field and keep watching (it is not final: the booth team is handling this sheet, so never let the guest send it again). Stop watching on printed, rejected or cancelled, or after 15 minutes with "Ask at the booth". A rejected sheet does not use up the code, so let the guest fix it and send again.`,
      'Send once per tap: disable the button while sending, and stop with a clear message if the send takes longer than 30 seconds. Never retry in a loop.',
      "The booth itself enforces its limits (how many sheets may wait, sheets per device); a refused sheet's message says why, so show it as is.",
      '',
      'THE SHEET (the booth checks this and turns away sheets that break it)',
      rulesFormatted,
    ].join('\n');
  }

  return [
    'Build a web app where a person makes stickers and sends a printed sheet of them to a sticker booth. What my app should do: [DESCRIBE YOUR APP HERE]',
    '',
    'BOOTH',
    `- Booth ID: ${boothId}`,
    `- The guest needs: ${guestNeeds}`,
    '',
    'FIREBASE (public settings, use exactly as given)',
    fbJson,
    'Sign in with the Firebase Auth JS SDK (signInAnonymously, auth only); before each request, get the ID token with `await auth.currentUser.getIdToken()` (it renews itself) and use it as <ID token>. Do not add Google sign-in: it will not work from this app. For everything else, use plain fetch, never the Firestore or Realtime Database SDKs.',
    '',
    'SENDING A SHEET (do exactly this)',
    `1. Read the booth: GET ${rtdbBaseUrl}/booths/${boothId}.json. If paused is true, tell the guest the booth is paused and stop. Keep its eventId.`,
    '2. Make a jobId of 20 random letters (upper- and lower-case may be mixed) and digits. The PNG file may be at most 7 MB (7340032 bytes).',
    `3. In ONE request: PATCH ${rtdbBaseUrl}/.json?auth=<ID token>&print=silent with body:`,
    JSON.stringify(
      {
        [`jobs/${boothId}/{jobId}`]: {
          uid: '<auth.currentUser.uid>',
          title: "<guest name, max 60, 'Guest' if empty>",
          eventId: '<from the booth>',
          status: 'submitted',
          bytes: 123456,
          createdAt: { '.sv': 'timestamp' },
          updatedAt: { '.sv': 'timestamp' },
        },
        [`sheets/${boothId}/{jobId}`]:
          '<the PNG as base64 WITHOUT data:image/png;base64, prefix>',
        [`queue/${boothId}/{jobId}`]: { '.sv': 'timestamp' },
      },
      null,
      2
    ),
    'With print=silent, a successful PATCH answers 204 No Content with an empty body: do not read it as JSON. Errors still come back with their status and an error message.',
    `"bytes" is a number (the PNG file's size in bytes), not text.`,
    'If the PATCH answers 401, the booth refused the sheet (it was paused or changed): read the booth again (step 1) and tell the guest. Do not resend automatically.',
    `4. Watch the job: GET ${rtdbBaseUrl}/jobs/${boothId}/{jobId}.json?auth=<ID token> every 3 seconds and show the guest its status: submitted or claimed = waiting; queued = in line (show position if present); printing; printed = "Collect your sheet at the booth"; rejected = show the message field; needs_attention = show the message field and keep watching (it is not final: the booth team is handling this sheet, so never let the guest send it again). Stop watching on printed, rejected or cancelled, or after 15 minutes with "Ask at the booth". After a rejected sheet, let the guest fix it and send again.`,
    'Send once per tap: disable the button while sending, and stop with a clear message if the send takes longer than 30 seconds. Never retry in a loop.',
    "The booth itself enforces its limits (how many sheets may wait, sheets per device); a refused sheet's message says why, so show it as is.",
    '',
    'THE SHEET (the booth checks this and turns away sheets that break it)',
    rulesFormatted,
  ].join('\n');
}

export function VibeScreen() {
  const { booth, boothId, setBoothId, boothLoading, boothNotFound } = useBooth();
  const [copied, setCopied] = useState(false);
  const [copyBlocked, setCopyBlocked] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const copiedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [boothIdDraft, setBoothIdDraft] = useState(boothId || '');
  const [boothError, setBoothError] = useState<string | null>(null);
  const [isEditingBooth, setIsEditingBooth] = useState(false);

  useEffect(() => {
    if (!isEditingBooth) {
      setBoothIdDraft(boothId || '');
    }
  }, [boothId, isEditingBooth]);

  const effectiveAccess =
    (booth?.access || 'codes') === 'open' ? 'open' : 'codes';
  const targetBoothId = boothId || 'default-booth';
  const promptText = useMemo(
    () => buildVibeCodingPrompt(targetBoothId, effectiveAccess),
    [targetBoothId, effectiveAccess]
  );

  const handleConnect = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = boothIdDraft.trim().toLowerCase();
    if (!cleaned) {
      setBoothError('Please enter a booth ID to connect.');
      return;
    }
    if (!BOOTH_ID_REGEX.test(cleaned)) {
      setBoothError('Invalid booth ID format. Example: booth-name');
      return;
    }
    setBoothError(null);
    setIsEditingBooth(false);
    setBoothId(cleaned);
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('booth', cleaned);
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {}
  };

  const handleCopyPrompt = async () => {
    try {
      if (
        typeof window === 'undefined' ||
        !window.isSecureContext ||
        !navigator.clipboard?.writeText
      ) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(promptText);
      trackMetric('vibe_prompt_copied', boothId);
      setCopied(true);
      setCopyBlocked(false);
      if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
      copiedTimeoutRef.current = setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn('Clipboard copy blocked or failed:', err);
      setCopyBlocked(true);
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.select();
        textareaRef.current.setSelectionRange(
          0,
          textareaRef.current.value.length
        );
      }
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="w-full app-min-vh safe-pad flex flex-col items-center justify-start text-left overflow-y-auto pb-4 sm:pb-[calc(env(safe-area-inset-bottom,0px)+96px)]"
    >
      <Header showSteps={false} />

      <div className="w-full max-w-[720px] px-3 sm:px-5 py-4 sm:py-6 flex flex-col gap-5 mx-auto">
        <div>
          <h1 className="font-display uppercase text-3xl sm:text-4xl text-[#f1f1ec] tracking-wide">
            Make your own sticker app
          </h1>
        </div>

        {boothId && !boothNotFound && !isEditingBooth ? (
          <div className="w-full flex items-start justify-between gap-2 p-2.5 bg-[#141414] border border-[var(--faint)] font-mono text-xs uppercase text-left">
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
                setBoothError(null);
              }}
              className="inline-flex items-center min-h-[44px] px-3 shrink-0 text-xs text-[#c6ff00] hover:underline cursor-pointer font-bold whitespace-nowrap"
            >
              Change Booth
            </button>
          </div>
        ) : boothNotFound && !isEditingBooth ? (
          <div className="w-full flex flex-col gap-2.5">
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
                  setBoothError(null);
                }}
                className="text-xs font-mono uppercase underline text-[#f1f1ec] hover:text-[#c6ff00] cursor-pointer shrink-0 font-bold"
              >
                Change ID
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleConnect}
            className="w-full flex flex-col gap-2 text-left"
          >
            <div className="flex items-stretch w-full gap-2">
              <input
                type="text"
                value={boothIdDraft}
                onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
                onChange={(e) => {
                  setBoothIdDraft(e.target.value);
                  if (boothError) setBoothError(null);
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
                    setBoothError(null);
                  }}
                  className="btn-secondary shrink-0 whitespace-nowrap h-11 !py-0 !px-3 !text-xs font-mono"
                >
                  Cancel
                </button>
              )}
            </div>
            {boothError && (
              <p className="font-mono text-xs uppercase tracking-wider text-[#ff4d3d] px-1 text-left whitespace-normal break-words">
                {boothError}
              </p>
            )}
          </form>
        )}

        <div className="w-full flex flex-col gap-2.5">
          <div className="flex items-start gap-3 p-3 bg-[#141414] border border-[var(--faint)]">
            <span className="w-6 h-6 rounded-none bg-[#c6ff00] text-[#0a0a0a] font-mono font-bold text-xs flex items-center justify-center shrink-0">
              1
            </span>
            <p className="font-mono text-xs sm:text-sm text-[#f1f1ec] leading-relaxed">
              Copy the prompt below.
            </p>
          </div>
          <div className="flex items-start gap-3 p-3 bg-[#141414] border border-[var(--faint)]">
            <span className="w-6 h-6 rounded-none bg-[#c6ff00] text-[#0a0a0a] font-mono font-bold text-xs flex items-center justify-center shrink-0">
              2
            </span>
            <p className="font-mono text-xs sm:text-sm text-[#f1f1ec] leading-relaxed">
              Paste it into an AI coding tool (AI Studio, or any tool that
              builds web apps) and add what your app should do.
            </p>
          </div>
          <div className="flex items-start gap-3 p-3 bg-[#141414] border border-[var(--faint)]">
            <span className="w-6 h-6 rounded-none bg-[#c6ff00] text-[#0a0a0a] font-mono font-bold text-xs flex items-center justify-center shrink-0">
              3
            </span>
            <p className="font-mono text-xs sm:text-sm text-[#f1f1ec] leading-relaxed">
              Build and try it.
            </p>
          </div>
          <div className="flex items-start gap-3 p-3 bg-[#141414] border border-[var(--faint)]">
            <span className="w-6 h-6 rounded-none bg-[#c6ff00] text-[#0a0a0a] font-mono font-bold text-xs flex items-center justify-center shrink-0">
              4
            </span>
            <p className="font-mono text-xs sm:text-sm text-[#f1f1ec] leading-relaxed">
              Send a sheet from your app.
              {effectiveAccess === 'codes' && (
                <>
                  {' '}
                  At this booth you need the code from your paper slip (a slip
                  prints one sheet).
                </>
              )}
            </p>
          </div>
        </div>

        <div className="w-full flex flex-col gap-2">
          <button
            type="button"
            onClick={handleCopyPrompt}
            className="btn-primary w-full min-h-[48px] !py-3 sm:!py-3.5 cursor-pointer shrink-0"
          >
            <span className="btn-primary-inner text-base sm:text-lg gap-2">
              {copied ? <Check size={18} /> : <Copy size={18} />}
              <span>{copied ? 'COPIED' : 'COPY PROMPT'}</span>
            </span>
          </button>
          <div aria-live="polite" className="sr-only">
            {copied ? 'Prompt copied to clipboard' : ''}
          </div>
          {copyBlocked && (
            <p className="font-mono text-xs uppercase tracking-wider text-[#ff4d3d] font-bold text-center">
              Your browser blocked copying. Tap the box below, then copy.
            </p>
          )}
        </div>

        <div className="w-full bg-[#141414] border border-[var(--faint)] p-3.5 sm:p-4 flex flex-col gap-2.5">
          <h2 className="font-mono text-xs uppercase tracking-[0.14em] text-[#c6ff00] font-bold">
            Sheet rules
          </h2>
          <ul className="flex flex-col gap-2 font-mono text-xs text-[#f1f1ec]/90 leading-relaxed">
            {SHEET_RULES_LIST.map((rule, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-[#c6ff00] shrink-0 font-bold leading-relaxed">
                  •
                </span>
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="w-full flex flex-col gap-1.5 pb-8">
          <div className="flex items-center justify-between px-1">
            <span className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)]">
              Prompt
            </span>
            <span className="font-mono text-xs uppercase text-[var(--on-surface-variant)]">
              Tap box to select all
            </span>
          </div>
          <textarea
            ref={textareaRef}
            readOnly={true}
            rows={12}
            value={promptText}
            onFocus={(e) => {
              e.currentTarget.select();
              e.currentTarget.setSelectionRange(
                0,
                e.currentTarget.value.length
              );
            }}
            onClick={(e) => {
              e.currentTarget.focus();
              e.currentTarget.select();
              e.currentTarget.setSelectionRange(
                0,
                e.currentTarget.value.length
              );
            }}
            className="w-full bg-[#141414] border border-[var(--faint)] focus:border-[#c6ff00] p-3 text-[#f1f1ec] font-mono text-base resize-y outline-none select-all transition-colors leading-relaxed"
            aria-label="Sticker booth app prompt"
          />
        </div>
      </div>

      <FooterBadges variant="inline" />
    </motion.div>
  );
}
