import React from 'react';
import { motion } from 'motion/react';
import { TriangleAlert } from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import { FooterBadges } from './FooterBadges';

export function ErrorScreen() {
  const { errorMessage, setErrorMessage, setAppState } = useAppContext();

  return (
    <motion.div
      key="screen-error"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="w-full app-vh safe-pad flex flex-col items-center justify-center p-8 overflow-y-auto overflow-x-hidden pb-4 sm:pb-[calc(env(safe-area-inset-bottom,0px)+96px)] text-center relative z-10 font-sans"
    >
      <div className="text-dm-error mb-12 drop-shadow-[0_0_30px_rgba(238,103,92,0.4)]">
        <TriangleAlert size={192} />
      </div>
      <h1 className="text-5xl font-bold text-dm-on-surface mb-8">
        System Anomaly Detected.
      </h1>
      <p className="text-2xl text-dm-on-surface-variant mb-4 max-w-2xl leading-relaxed font-light">
        Neural processing interrupted. Please verify backend parameters and name
        input, then try again.
      </p>
      {errorMessage && (
        <div className="bg-dm-error/10 border border-dm-error/30 text-dm-error p-4 rounded-xl mb-16 max-w-2xl w-full text-left font-mono text-sm overflow-auto">
          {errorMessage}
        </div>
      )}
      {errorMessage === 'Failed to read camera buffer. Please try again.' ? (
        <button
          onClick={() => window.location.reload()}
          className="glass-panel text-white py-8 px-16 rounded-full text-3xl font-bold active:scale-95 transition-all border border-white/10 cursor-pointer bg-gradient-to-r from-red-500 to-orange-500"
        >
          Retry &amp; Reload Page
        </button>
      ) : (
        <button
          onClick={() => {
            setErrorMessage(null);
            setAppState('WELCOME');
          }}
          className="glass-panel text-white py-8 px-16 rounded-full text-3xl font-bold active:scale-95 transition-all border border-white/10 cursor-pointer bg-gradient-to-r from-[#4285F4] to-[#34A853]"
        >
          Return to Camera
        </button>
      )}
      <FooterBadges variant="inline" />
    </motion.div>
  );
}
