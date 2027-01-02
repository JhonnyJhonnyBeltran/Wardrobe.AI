'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { triggerHaptic } from '@/lib/haptic';

const SESSION_FLAG = 'klozet_launch_splash_done';

/**
 * Modern Twitter/X & Apple-grade Launch Opening Transition:
 * - Seamless handoff from native iOS LaunchScreen.
 * - Centered black Kloe mascot logo (/k-bubble-black.png) on crisp white canvas.
 * - Anticipation dip (scale 1 -> 0.82, 160ms) followed by exponential zoom-through expansion
 *   (scale 0.82 -> 16 + backdrop fade-out) in ~650ms total.
 * - Runs strictly once per cold app session and unmounts cleanly afterwards.
 */
export default function LaunchSplashOverlay() {
  const startedRef = useRef(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [visible, setVisible] = useState(false);
  const [stage, setStage] = useState<'hold' | 'anticipation' | 'expand'>('hold');
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || startedRef.current) return;
    startedRef.current = true;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    setPrefersReducedMotion(reduced);

    // Detect dark mode synchronously (DOM class, persisted theme preference, or OS preference)
    try {
      const rootHasDark = document.documentElement.classList.contains('dark');
      const savedTheme = localStorage.getItem('klozet-theme') || localStorage.getItem('theme');
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
      setIsDark(rootHasDark || savedTheme === 'dark' || (savedTheme !== 'light' && prefersDark));
    } catch {
      setIsDark(false);
    }

    try {
      if (sessionStorage.getItem(SESSION_FLAG) === '1') {
        return;
      }
      sessionStorage.setItem(SESSION_FLAG, '1');
    } catch {
      // Proceed cleanly if sessionStorage is restricted
    }

    setVisible(true);

    // Immediately hand off from native Capacitor SplashScreen with zero gap
    if (Capacitor.isNativePlatform()) {
      import('@capacitor/splash-screen')
        .then(({ SplashScreen }) => SplashScreen.hide({ fadeOutDuration: 0 }))
        .catch(() => {});
    }

    if (reduced) {
      const tEnd = window.setTimeout(() => setVisible(false), 240);
      return () => window.clearTimeout(tEnd);
    }

    // Beat 1: Subtle weighted anticipation crouch (ux-motion #2)
    const tAnticipate = window.setTimeout(() => {
      setStage('anticipation');
    }, 60);

    // Beat 2: Exponential zoom-through expansion + light Taptic haptic
    const tExpand = window.setTimeout(() => {
      setStage('expand');
      try {
        triggerHaptic('light');
      } catch {}
    }, 220);

    // Unmount cleanly after expansion finishes (failsafe guarantees splash can never stick)
    const tUnmount = window.setTimeout(() => {
      setVisible(false);
    }, 760);

    return () => {
      window.clearTimeout(tAnticipate);
      window.clearTimeout(tExpand);
      window.clearTimeout(tUnmount);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="klozet-launch-splash"
          aria-hidden="true"
          initial={{ opacity: 1 }}
          animate={{
            opacity: stage === 'expand' ? 0 : 1,
          }}
          exit={{ opacity: 0 }}
          transition={
            prefersReducedMotion
              ? { duration: 0.2 }
              : {
                  duration: 0.34,
                  delay: stage === 'expand' ? 0.14 : 0,
                  ease: [0.32, 0.72, 0, 1],
                }
          }
          className={`fixed inset-0 z-[99999] flex items-center justify-center overflow-hidden select-none ${
            isDark ? 'bg-[#111113]' : 'bg-white'
          } ${stage === 'expand' ? 'pointer-events-none' : 'pointer-events-auto'}`}
        >
          <motion.img
            src={isDark ? '/k-bubble-white.png' : '/k-bubble-black.png'}
            alt="Klozet"
            width={92}
            height={106}
            draggable={false}
            initial={{ scale: 1, opacity: 1 }}
            animate={
              prefersReducedMotion
                ? { scale: 1, opacity: 1 }
                : stage === 'anticipation'
                  ? {
                      scale: 0.82,
                      opacity: 1,
                      transition: {
                        duration: 0.16,
                        ease: [0.4, 0, 0.2, 1],
                      },
                    }
                  : stage === 'expand'
                    ? {
                        scale: 16,
                        opacity: 0,
                        transition: {
                          scale: { duration: 0.48, ease: [0.72, 0, 0.2, 1] },
                          opacity: { duration: 0.3, delay: 0.12, ease: 'easeOut' },
                        },
                      }
                    : { scale: 1, opacity: 1 }
            }
            className="w-[88px] h-[102px] object-contain will-change-transform"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
