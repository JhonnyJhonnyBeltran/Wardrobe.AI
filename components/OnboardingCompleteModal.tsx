'use client';

import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import KloeMascot from '@/components/KloeMascot';
import { useTourStore } from '@/store/tourStore';
import { haptics } from '@/lib/haptic';
import { launchGarmentConfetti } from '@/lib/confetti';
import { useTranslation } from '@/lib/i18n';

/**
 * Floating celebration modal shown when the user completes all in-app onboarding steps.
 * Styled to match StreakCelebrationOverlay (pure radial-gradient glow, zero WKWebView blur artifacts)
 * and fires top-layer confetti above the modal.
 */
export function OnboardingCompleteModal() {
  const { showAllCompletedModal, hideAllCompletedModal } = useTourStore();
  const { tr } = useTranslation();

  useEffect(() => {
    if (!showAllCompletedModal) return;
    try { haptics.success(); } catch {}
    launchGarmentConfetti();
  }, [showAllCompletedModal]);

  const handleClose = () => {
    try { haptics.tap(); } catch {}
    hideAllCompletedModal();
  };

  return (
    <AnimatePresence>
      {showAllCompletedModal && (
        <motion.div
          key="onboarding-complete-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={handleClose}
          className="fixed inset-0 z-[10060] flex items-center justify-center p-5 bg-black/55 backdrop-blur-md"
        >
          <motion.div
            key="onboarding-complete-card"
            initial={{ opacity: 0, scale: 0.88, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 14 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[330px] rounded-[32px] bg-[var(--background)] border border-[var(--border-color)] shadow-[0_24px_64px_rgba(0,0,0,0.32)] px-6 pt-8 pb-6 flex flex-col items-center text-center overflow-hidden"
          >
            {/* Pure radial-gradient pink glow (no CSS blur filter artifacts on iOS WKWebView) */}
            <div
              className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,102,196,0.26) 0%, rgba(255,102,196,0.08) 45%, rgba(255,102,196,0) 72%)',
              }}
            />

            {/* Close button */}
            <button
              type="button"
              onClick={handleClose}
              aria-label={tr('Cerrar')}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--border-color)] flex items-center justify-center text-[var(--foreground-secondary)] transition-colors cursor-pointer z-10"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Animated Kloe Mascot */}
            <motion.div
              animate={{ y: [0, -7, 0] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
              className="relative z-10 mb-4"
            >
              <KloeMascot mood="happy" size="lg" className="!w-24 !h-24" />
            </motion.div>

            <h2 className="relative z-10 text-2xl font-bold tracking-tight text-[var(--foreground)]">
              {tr('¡Felicidades!')}
            </h2>

            <p className="relative z-10 mt-2 text-sm text-[var(--foreground-secondary)] leading-relaxed max-w-[260px]">
              {tr('Has completado todos los pasos. Tu armario digital ya está listo para brillar.')}
            </p>

            <button
              type="button"
              onClick={handleClose}
              className="relative z-10 mt-6 w-full h-12 rounded-full kz-pink-surface text-white font-semibold text-sm shadow-lg active:scale-[0.97] transition-transform cursor-pointer"
            >
              {tr('Continuar')}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
