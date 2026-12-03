import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';

export function AdminScreen() {
  const {
    setAppState,
    previousAppState,
    individualPrompts,
    setIndividualPrompts,
  } = useAppContext();

  const [draft, setDraft] = useState(individualPrompts.join('\n'));
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    const lines = draft
      .split('\n')
      .filter((line) => line.trim() !== '');
    setIndividualPrompts(lines);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <motion.div
      key="admin-screen"
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className="w-full app-min-vh safe-pad bg-[#0a0a0a] text-[#f1f1ec] font-sans antialiased flex flex-col items-center justify-start px-3 py-6 sm:p-6 md:p-12 relative z-20 overflow-y-auto overflow-x-hidden"
    >
      <div className="w-full max-w-4xl flex items-center justify-start mb-4">
        <button
          onClick={() =>
            setAppState(
              previousAppState && previousAppState !== 'ADMIN'
                ? previousAppState
                : 'WELCOME'
            )
          }
          className="btn-secondary !py-1.5 !px-3.5 !text-xs font-mono flex items-center gap-2"
        >
          <ArrowLeft size={14} /> Back
        </button>
      </div>

      <div className="w-full max-w-4xl flex flex-col justify-between py-4 sm:py-8 space-y-6 sm:space-y-8 min-h-[60vh]">
        <header className="space-y-2 text-center select-none">
          <h1 className="font-display uppercase text-3xl md:text-5xl text-[#f1f1ec]">
            Settings &amp; Configuration
          </h1>
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)]">
            Admin overrides and prompt management
          </p>
        </header>

        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full dm-panel rounded-none p-4 sm:p-6 border border-[var(--faint)] bg-[#141414] shadow-none relative overflow-hidden"
        >
          <div className="space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-2 pb-2 border-b border-[var(--faint)]">
                <MessageSquare className="w-4 h-4 text-[#c6ff00]" />
                <span className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--on-surface-variant)]">
                  Configurable Prompts
                </span>
              </div>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="ENTER PROMPTS (ONE PER LINE)..."
                className="w-full h-64 bg-transparent border-0 border-b border-b-[var(--faint)] focus:border-b-2 focus:border-b-[#c6ff00] p-3 text-[#f1f1ec] placeholder:text-[var(--on-surface-variant)] outline-none transition-colors font-mono text-xs resize-y rounded-none"
              />
              <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] mt-2">
                One prompt per line. Use {'{subject}'} for the person.
              </p>
            </div>

            <button
              onClick={handleSave}
              className={
                saved
                  ? 'btn-secondary !text-xs font-mono !border-[#c6ff00] !text-[#c6ff00]'
                  : 'btn-primary !text-sm font-mono'
              }
            >
              {saved ? (
                <span>Saved!</span>
              ) : (
                <span className="btn-primary-inner px-6 py-2">
                  Save Settings
                </span>
              )}
            </button>
          </div>
        </motion.section>
      </div>
    </motion.div>
  );
}
