'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ArrowRight, Plus, Search, Check, X } from 'lucide-react';
import { haptics } from '@/lib/haptic';
import { STREAK_MILESTONES, getStreakVisualForTier } from '@/lib/streak';

interface CalendarIntroModalProps {
  isOpen: boolean;
  streak: number;
  onClose: () => void;
}

/**
 * Code-driven iOS Widget Installation Preview ("video preview" loop in 4 phases):
 *  0: Home Screen + iOS "Editar / Añadir widget" pill -> tap pulse
 *  1: iOS Widget Gallery list -> tap "Klozet" row
 *  2: Klozet Widget Preview card (clean, no weather) + "Añadir widget" button -> tap pulse
 *  3: Added confirmation on Home Screen
 */
function IosWidgetCodePreview() {
  const [phase, setPhase] = useState<0 | 1 | 2 | 3>(0);
  const [pressing, setPressing] = useState(false);

  useEffect(() => {
    let t1: ReturnType<typeof setTimeout>;
    let t2: ReturnType<typeof setTimeout>;

    const runStep = (current: 0 | 1 | 2 | 3) => {
      setPressing(false);
      if (current < 3) {
        t1 = setTimeout(() => setPressing(true), 1150);
        t2 = setTimeout(() => {
          const next = ((current + 1) % 4) as 0 | 1 | 2 | 3;
          setPhase(next);
        }, 1750);
      } else {
        t2 = setTimeout(() => setPhase(0), 2100);
      }
    };

    runStep(phase);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [phase]);

  return (
    <div className="relative w-full h-[238px] rounded-[24px] overflow-hidden bg-gradient-to-b from-zinc-900 via-zinc-900 to-zinc-950 border border-black/10 dark:border-white/10 shadow-inner select-none">
      {/* Subtle iOS status bar */}
      <div className="absolute top-2.5 left-4 right-4 flex items-center justify-between text-[10px] font-semibold text-white/75 z-20 pointer-events-none">
        <span>9:41</span>
        <div className="w-16 h-4 rounded-full bg-black/90" />
        <div className="flex items-center gap-1">
          <span className="w-3 h-2 rounded-[2px] border border-white/70 inline-block relative">
            <span className="absolute inset-0.5 bg-white rounded-[1px]" />
          </span>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {/* PHASE 0: iOS Home Screen — Tap "Añadir widget" pill */}
        {phase === 0 && (
          <motion.div
            key="ios-phase-0"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.25 }}
            className="absolute inset-0 pt-9 px-4 pb-4 flex flex-col justify-between"
          >
            {/* Top-left iOS "Añadir widget" pill button */}
            <div className="flex items-center justify-between">
              <div className="relative">
                <motion.div
                  animate={pressing ? { scale: 0.9 } : { scale: 1 }}
                  transition={{ duration: 0.14 }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/20 backdrop-blur-md border border-white/25 text-white text-[11px] font-semibold shadow-md"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir widget</span>
                </motion.div>
                {/* Animated touch ripple */}
                {pressing && (
                  <motion.span
                    initial={{ scale: 0.4, opacity: 0.95 }}
                    animate={{ scale: 1.75, opacity: 0 }}
                    transition={{ duration: 0.45 }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#FF66C4]/70 pointer-events-none"
                  />
                )}
                <motion.span
                  animate={pressing ? { scale: 0.8, opacity: 1 } : { scale: 1, opacity: 0.85 }}
                  className="absolute -right-1.5 -bottom-1.5 w-4 h-4 rounded-full bg-white border-2 border-[#FF66C4] shadow-md pointer-events-none"
                />
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white/15 text-white/80 text-[10px] font-semibold">
                OK
              </span>
            </div>

            {/* Blurred jiggling app icons mockup */}
            <div className="grid grid-cols-4 gap-3 px-2 my-auto opacity-65">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                <div
                  key={i}
                  className="aspect-square rounded-[12px] bg-white/12 border border-white/10"
                />
              ))}
            </div>

            <p className="text-[11px] text-white/70 text-center font-medium">
              1. Mantén pulsada la pantalla y toca <strong className="text-white">Añadir widget</strong>
            </p>
          </motion.div>
        )}

        {/* PHASE 1: iOS Widget Gallery Sheet — Select Klozet */}
        {phase === 1 && (
          <motion.div
            key="ios-phase-1"
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="absolute inset-x-2.5 bottom-2 top-8 rounded-[20px] bg-zinc-800/95 border border-white/10 p-3 flex flex-col gap-2.5 shadow-2xl"
          >
            {/* iOS Widget Search Bar */}
            <div className="h-8 rounded-xl bg-white/10 px-2.5 flex items-center gap-2 text-white/60 text-[11px]">
              <Search className="w-3.5 h-3.5" />
              <span className="text-white font-medium">Klozet</span>
            </div>

            {/* Widget App Rows */}
            <div className="space-y-1.5 flex-1">
              <div className="relative">
                <motion.div
                  animate={pressing ? { scale: 0.96, backgroundColor: 'rgba(255,102,196,0.22)' } : { scale: 1 }}
                  transition={{ duration: 0.14 }}
                  className="flex items-center justify-between px-2.5 py-2 rounded-2xl bg-white/10 border border-white/15"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-white p-1 flex items-center justify-center shrink-0">
                      <img src="/klozet-logo.png" alt="Klozet" className="w-full h-full object-contain" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white leading-tight">Klozet</p>
                      <p className="text-[10px] text-white/60 leading-tight">Tu look y racha</p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-white/60" />
                </motion.div>
                {pressing && (
                  <motion.span
                    initial={{ scale: 0.4, opacity: 0.9 }}
                    animate={{ scale: 1.8, opacity: 0 }}
                    transition={{ duration: 0.45 }}
                    className="absolute right-8 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#FF66C4]/70 pointer-events-none"
                  />
                )}
                <motion.span
                  animate={pressing ? { scale: 0.8 } : { scale: 1 }}
                  className="absolute right-7 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-2 border-[#FF66C4] shadow-md pointer-events-none"
                />
              </div>

              <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-2xl bg-white/5 opacity-45">
                <div className="w-8 h-8 rounded-xl bg-white/15" />
                <div className="h-2.5 w-20 rounded-full bg-white/20" />
              </div>
            </div>

            <p className="text-[11px] text-white/70 text-center font-medium">
              2. Busca y selecciona <strong className="text-white">Klozet</strong>
            </p>
          </motion.div>
        )}

        {/* PHASE 2: Klozet Widget Card + "Añadir widget" button */}
        {phase === 2 && (
          <motion.div
            key="ios-phase-2"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="absolute inset-x-2.5 bottom-2 top-8 rounded-[20px] bg-zinc-800/95 border border-white/10 p-3 flex flex-col items-center justify-between shadow-2xl"
          >
            {/* Mini Klozet Small Widget Preview (Clean — NO weather/temp/city) */}
            <div className="w-[116px] h-[116px] rounded-[24px] bg-[#FF66C4] p-2.5 relative overflow-hidden shadow-lg flex items-center justify-between">
              <div className="flex flex-col justify-between h-full z-10">
                <div className="flex items-center gap-1 text-white">
                  <span
                    aria-hidden="true"
                    className="block w-4 h-[18px] bg-white"
                    style={{
                      WebkitMaskImage: "url('/streak-flame.png')",
                      maskImage: "url('/streak-flame.png')",
                      WebkitMaskRepeat: 'no-repeat',
                      maskRepeat: 'no-repeat',
                      WebkitMaskPosition: 'center',
                      maskPosition: 'center',
                      WebkitMaskSize: 'contain',
                      maskSize: 'contain',
                    }}
                  />
                  <span className="text-base font-bold leading-none">7</span>
                </div>
                <img
                  src="/landing/kloe-landing-blanco.png"
                  alt="Kloe"
                  className="w-11 h-auto object-contain opacity-95 -ml-1 -mb-1"
                />
              </div>
              <div className="w-12 h-24 flex items-center justify-center">
                <img
                  src="/landing/piezas/chaqueta-militar.png"
                  alt="Outfit"
                  className="w-full h-full object-contain drop-shadow-sm"
                />
              </div>
            </div>

            {/* iOS "Añadir widget" primary button */}
            <div className="relative w-full max-w-[190px]">
              <motion.div
                animate={pressing ? { scale: 0.92 } : { scale: 1 }}
                transition={{ duration: 0.14 }}
                className="w-full py-2 rounded-full bg-[#FF66C4] text-white text-xs font-bold text-center shadow-md"
              >
                + Añadir widget
              </motion.div>
              {pressing && (
                <motion.span
                  initial={{ scale: 0.4, opacity: 0.95 }}
                  animate={{ scale: 1.8, opacity: 0 }}
                  transition={{ duration: 0.45 }}
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/80 pointer-events-none"
                />
              )}
              <motion.span
                animate={pressing ? { scale: 0.8 } : { scale: 1 }}
                className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-2 border-zinc-900 shadow-md pointer-events-none"
              />
            </div>

            <p className="text-[11px] text-white/70 text-center font-medium">
              3. Pulsa <strong className="text-white">Añadir widget</strong> y listo
            </p>
          </motion.div>
        )}

        {/* PHASE 3: Confirmed on Home Screen */}
        {phase === 3 && (
          <motion.div
            key="ios-phase-3"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className="absolute inset-0 pt-10 px-4 pb-4 flex flex-col items-center justify-center gap-3"
          >
            <motion.div
              initial={{ scale: 0.7 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
              className="w-12 h-12 rounded-full bg-[#FF66C4] text-white flex items-center justify-center shadow-lg"
            >
              <Check className="w-6 h-6" strokeWidth={3} />
            </motion.div>
            <p className="text-xs font-bold text-white">Widget de Klozet en tu pantalla</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Step progress dots */}
      <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-20 pointer-events-none">
        {[0, 1, 2, 3].map((idx) => (
          <span
            key={idx}
            className={`h-1 rounded-full transition-all duration-300 ${
              phase === idx ? 'w-4 bg-[#FF66C4]' : 'w-1.5 bg-white/30'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export default function CalendarIntroModal({ isOpen, streak, onClose }: CalendarIntroModalProps) {
  const [step, setStep] = useState<0 | 1>(0);
  const [tierIdx, setTierIdx] = useState<number>(0);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (isOpen) {
      setStep(0);
      setTierIdx(0);
    }
  }, [isOpen]);

  // Smoothly cycle through all 5 official streak colors (pink -> red -> green -> blue -> gold)
  useEffect(() => {
    if (!isOpen || step !== 0 || prefersReducedMotion) return;
    const interval = setInterval(() => {
      setTierIdx((prev) => (prev + 1) % STREAK_MILESTONES.length);
    }, 1350);
    return () => clearInterval(interval);
  }, [isOpen, step, prefersReducedMotion]);

  const activeMilestone = STREAK_MILESTONES[tierIdx] ?? STREAK_MILESTONES[0];
  const activeVisual = getStreakVisualForTier(activeMilestone.tier);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[5050] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-md"
          />

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.12 } }
                : { opacity: 0, scale: 0.95, y: 10, transition: { duration: 0.13, ease: [0.4, 0, 1, 1] } }
            }
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            drag={prefersReducedMotion ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.08, bottom: 0.25 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 420) {
                haptics.tap();
                onClose();
              }
            }}
            className="relative z-10 w-full max-w-[360px] rounded-[30px] bg-[var(--card-bg)] border border-[var(--border-color)] shadow-2xl p-5 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onClose();
              }}
              aria-label="Cerrar"
              className="absolute top-3 right-3 z-20 w-11 h-11 rounded-full flex items-center justify-center text-[var(--foreground-secondary)] hover:text-[var(--foreground)] hover:bg-[var(--background-secondary)] active:scale-90 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <AnimatePresence mode="wait">
              {step === 0 ? (
                <motion.div
                  key="step-streak"
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16, transition: { duration: 0.13 } }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-col items-center text-center pt-3"
                >
                  {/* Animated Official Streak Flame Stage with Color-Cycling Evolution */}
                  <div className="relative mb-4 flex flex-col items-center">
                    <motion.div
                      animate={{
                        backgroundColor: `${activeVisual.color}18`,
                        borderColor: `${activeVisual.color}38`,
                      }}
                      transition={{ duration: 0.45, ease: 'easeInOut' }}
                      className="relative w-32 h-28 rounded-[28px] border flex items-center justify-center gap-1.5 overflow-hidden"
                    >
                      {/* Breathing radial halo tinted to active tier color */}
                      <motion.span
                        aria-hidden="true"
                        animate={
                          prefersReducedMotion
                            ? { opacity: activeVisual.hasGlow ? 0.24 : 0.12 }
                            : {
                                opacity: activeVisual.hasGlow ? [0.22, 0.38, 0.22] : [0.1, 0.18, 0.1],
                                scale: [0.95, 1.08, 0.95],
                              }
                        }
                        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                        className="pointer-events-none absolute w-36 h-36 rounded-full"
                        style={{
                          background: `radial-gradient(circle, ${activeVisual.color} 0%, transparent 68%)`,
                        }}
                      />

                      {/* Official /streak-flame.png mask silhouette with smooth color evolution */}
                      <motion.div
                        key={`flame-pop-${tierIdx}`}
                        initial={prefersReducedMotion ? false : { scale: 0.88, y: 2 }}
                        animate={{ scale: [1, 1.1, 1], y: [0, -3, 0] }}
                        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                        className="relative z-10 flex items-center justify-center"
                        style={{
                          filter: activeVisual.hasGlow
                            ? `drop-shadow(${activeVisual.glowShadow})`
                            : undefined,
                        }}
                      >
                        <motion.span
                          aria-hidden="true"
                          animate={{ backgroundColor: activeVisual.color }}
                          transition={{ duration: 0.45, ease: 'easeInOut' }}
                          className="block w-[50px] h-[58px]"
                          style={{
                            WebkitMaskImage: "url('/streak-flame.png')",
                            maskImage: "url('/streak-flame.png')",
                            WebkitMaskRepeat: 'no-repeat',
                            maskRepeat: 'no-repeat',
                            WebkitMaskPosition: 'center',
                            maskPosition: 'center',
                            WebkitMaskSize: 'contain',
                            maskSize: 'contain',
                          }}
                        />
                      </motion.div>

                      {/* Rolling puffy milestone number */}
                      <div className="relative z-10 h-11 min-w-[42px] flex items-center justify-center overflow-hidden">
                        <AnimatePresence mode="popLayout" initial={false}>
                          <motion.span
                            key={activeMilestone.days}
                            initial={prefersReducedMotion ? { opacity: 0 } : { y: 16, opacity: 0, scale: 0.85 }}
                            animate={{ y: 0, opacity: 1, scale: 1 }}
                            exit={prefersReducedMotion ? { opacity: 0 } : { y: -16, opacity: 0, scale: 0.85 }}
                            transition={{ type: 'spring', stiffness: 440, damping: 28 }}
                            className="text-[32px] font-bold tabular-nums leading-none tracking-tight select-none"
                            style={{
                              color: activeVisual.color,
                              fontFamily: 'var(--font-bubble), ui-rounded, "SF Pro Rounded", sans-serif',
                            }}
                          >
                            {activeMilestone.days}
                          </motion.span>
                        </AnimatePresence>
                      </div>
                    </motion.div>

                    {/* Interactive milestone color progression dots */}
                    <div className="mt-2.5 flex items-center gap-2">
                      {STREAK_MILESTONES.map((m, idx) => {
                        const v = getStreakVisualForTier(m.tier);
                        const isCurrent = idx === tierIdx;
                        return (
                          <button
                            key={m.days}
                            type="button"
                            onClick={() => {
                              haptics.tap();
                              setTierIdx(idx);
                            }}
                            aria-label={`${m.days} días`}
                            className="p-1 cursor-pointer"
                          >
                            <motion.span
                              animate={{
                                scale: isCurrent ? 1.25 : 1,
                                opacity: isCurrent ? 1 : 0.45,
                              }}
                              transition={{ type: 'spring', stiffness: 480, damping: 28 }}
                              className="block w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: v.color }}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <h2 className="text-xl font-bold tracking-tight text-[var(--foreground)]">
                    Tu racha de looks
                  </h2>

                  <p className="mt-2.5 text-sm text-[var(--foreground-secondary)] leading-relaxed">
                    Añade tu outfit de cada día en el calendario para encender y subir tu racha. Tu
                    llama evoluciona de color a los 7, 30, 50 y 100 días.
                  </p>

                  {streak > 0 && (
                    <p className="mt-1.5 text-xs font-semibold text-[#FF66C4]">
                      Racha actual: {streak} {streak === 1 ? 'día' : 'días'}
                    </p>
                  )}

                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scaleX: 1.04, scaleY: 0.94 }}
                    transition={{ duration: 0.09 }}
                    onClick={() => {
                      haptics.selection();
                      setStep(1);
                    }}
                    className="mt-6 w-full py-3.5 rounded-full bg-[#FF66C4] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md cursor-pointer"
                  >
                    <span>Siguiente</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </motion.div>
              ) : (
                <motion.div
                  key="step-widget"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 16, transition: { duration: 0.13 } }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-col items-center text-center pt-1"
                >
                  <IosWidgetCodePreview />

                  <h2 className="mt-4 text-lg font-bold tracking-tight text-[var(--foreground)]">
                    Pon el widget en tu iPhone
                  </h2>

                  <p className="mt-1.5 text-xs sm:text-sm text-[var(--foreground-secondary)] leading-relaxed">
                    Verás tu outfit del día y tu racha directamente en la pantalla de inicio.
                  </p>

                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scaleX: 1.04, scaleY: 0.94 }}
                    transition={{ duration: 0.09 }}
                    onClick={() => {
                      haptics.success();
                      onClose();
                    }}
                    className="mt-5 w-full py-3.5 rounded-full bg-[#FF66C4] text-white text-sm font-bold shadow-md cursor-pointer"
                  >
                    Entendido
                  </motion.button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
