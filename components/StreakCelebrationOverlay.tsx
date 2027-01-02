'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import KloeMascot from '@/components/KloeMascot';
import {
  getNextStreakMilestone,
  getStreakVisualForTier,
  type StreakTier,
} from '@/lib/streak';
import { triggerHaptic } from '@/lib/haptic';
import { useTranslation } from '@/lib/i18n';
import { launchStreakConfetti } from '@/lib/confetti';

export interface StreakCelebrationDetail {
  prevStreak: number;
  nextStreak: number;
  prevTier: StreakTier;
  nextTier: StreakTier;
  isEvolution: boolean;
  recovered?: boolean;
}

const SPARK_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

function getCelebrationCopy(
  lang: string,
  detail: StreakCelebrationDetail
): { title: string; subtitle: string; cta: string } {
  const code = (lang || 'es').toLowerCase().slice(0, 2);
  const nextMilestone = getNextStreakMilestone(detail.nextStreak);
  const rem = nextMilestone?.daysRemaining ?? null;

  const cta =
    code === 'en'
      ? 'Continue'
      : code === 'fr'
        ? 'Continuer'
        : code === 'de'
          ? 'Weiter'
          : code === 'it'
            ? 'Continua'
            : code === 'pt'
              ? 'Continuar'
              : 'Continuar';

  if (detail.recovered) {
    if (code === 'en') {
      return {
        title: 'Streak recovered!',
        subtitle: `Back on track with ${detail.nextStreak} days`,
        cta,
      };
    }
    if (code === 'fr') {
      return {
        title: 'Série récupérée !',
        subtitle: `Tu repars avec ${detail.nextStreak} jours`,
        cta,
      };
    }
    if (code === 'de') {
      return {
        title: 'Serie gerettet!',
        subtitle: `Wieder aktiv mit ${detail.nextStreak} Tagen`,
        cta,
      };
    }
    if (code === 'it') {
      return {
        title: 'Serie recuperata!',
        subtitle: `Torni in pista con ${detail.nextStreak} giorni`,
        cta,
      };
    }
    if (code === 'pt') {
      return {
        title: 'Série recuperada!',
        subtitle: `De volta com ${detail.nextStreak} dias`,
        cta,
      };
    }
    return {
      title: '¡Racha recuperada!',
      subtitle: `Vuelves al ritmo con ${detail.nextStreak} ${detail.nextStreak === 1 ? 'día' : 'días'}`,
      cta,
    };
  }

  if (detail.isEvolution) {
    switch (detail.nextTier) {
      case 'gold':
        return {
          title:
            code === 'en'
              ? 'Golden flame unlocked!'
              : code === 'fr'
                ? 'Flamme dorée débloquée !'
                : code === 'de'
                  ? 'Goldene Flamme erreicht!'
                  : code === 'it'
                    ? 'Fiamma dorata sbloccata!'
                    : code === 'pt'
                      ? 'Chama dourada desbloqueada!'
                      : '¡Llama dorada desbloqueada!',
          subtitle:
            code === 'en'
              ? '100 days of consistent style'
              : code === 'fr'
                ? '100 jours d\'affilée avec Klozet'
                : code === 'de'
                  ? '100 Tage am Stück mit Klozet'
                  : code === 'it'
                    ? '100 giorni di fila con Klozet'
                    : code === 'pt'
                      ? '100 dias seguidos com Klozet'
                      : '100 días seguidos con Klozet',
          cta,
        };
      case 'blue':
        return {
          title:
            code === 'en'
              ? 'Blue flame unlocked!'
              : code === 'fr'
                ? 'Flamme bleue débloquée !'
                : code === 'de'
                  ? 'Blaue Flamme erreicht!'
                  : code === 'it'
                    ? 'Fiamma blu sbloccata!'
                    : code === 'pt'
                      ? 'Chama azul desbloqueada!'
                      : '¡Llama azul desbloqueada!',
          subtitle:
            code === 'en'
              ? `${rem ?? 50} more days to golden flame`
              : code === 'fr'
                ? `Encore ${rem ?? 50} jours pour la flamme dorée`
                : code === 'de'
                  ? `Noch ${rem ?? 50} Tage bis zur goldenen Flamme`
                  : code === 'it'
                    ? `Altri ${rem ?? 50} giorni per la fiamma dorata`
                    : code === 'pt'
                      ? `Mais ${rem ?? 50} dias para a chama dourada`
                      : `${rem ?? 50} días más para la llama dorada`,
          cta,
        };
      case 'green':
        return {
          title:
            code === 'en'
              ? 'Glowing green flame!'
              : code === 'fr'
                ? 'Flamme verte brillante !'
                : code === 'de'
                  ? 'Leuchtende grüne Flamme!'
                  : code === 'it'
                    ? 'Fiamma verde luminosa!'
                    : code === 'pt'
                      ? 'Chama verde brilhante!'
                      : '¡Llama verde con brillo!',
          subtitle:
            code === 'en'
              ? `${rem ?? 20} more days to blue flame`
              : code === 'fr'
                ? `Encore ${rem ?? 20} jours pour la flamme bleue`
                : code === 'de'
                  ? `Noch ${rem ?? 20} Tage bis zur blauen Flamme`
                  : code === 'it'
                    ? `Altri ${rem ?? 20} giorni per la fiamma blu`
                    : code === 'pt'
                      ? `Mais ${rem ?? 20} dias para a chama azul`
                      : `${rem ?? 20} días más para la llama azul`,
          cta,
        };
      case 'red':
        return {
          title:
            code === 'en'
              ? 'Red flame unlocked!'
              : code === 'fr'
                ? 'Flamme rouge débloquée !'
                : code === 'de'
                  ? 'Rote Flamme erreicht!'
                  : code === 'it'
                    ? 'Fiamma rossa sbloccata!'
                    : code === 'pt'
                      ? 'Chama vermelha desbloqueada!'
                      : '¡Llama roja desbloqueada!',
          subtitle:
            code === 'en'
              ? `${rem ?? 23} more days to glowing green flame`
              : code === 'fr'
                ? `Encore ${rem ?? 23} jours pour améliorer ta flamme`
                : code === 'de'
                  ? `Noch ${rem ?? 23} Tage bis zur nächsten Flamme`
                  : code === 'it'
                    ? `Altri ${rem ?? 23} giorni per evolvere la fiamma`
                    : code === 'pt'
                      ? `Mais ${rem ?? 23} dias para evoluir sua chama`
                      : `${rem ?? 23} días más para mejorar tu llama`,
          cta,
        };
      case 'pink':
      default:
        return {
          title:
            code === 'en'
              ? 'Streak started!'
              : code === 'fr'
                ? 'Série lancée !'
                : code === 'de'
                  ? 'Serie gestartet!'
                  : code === 'it'
                    ? 'Serie iniziata!'
                    : code === 'pt'
                      ? 'Série iniciada!'
                      : '¡Racha encendida!',
          subtitle:
            rem !== null
              ? code === 'en'
                ? `${rem} more ${rem === 1 ? 'day' : 'days'} to upgrade your flame`
                : code === 'fr'
                  ? `Encore ${rem} ${rem === 1 ? 'jour' : 'jours'} pour améliorer ta flamme`
                  : code === 'de'
                    ? `Noch ${rem} ${rem === 1 ? 'Tag' : 'Tage'} bis zur nächsten Flamme`
                    : code === 'it'
                      ? `Altri ${rem} ${rem === 1 ? 'giorno' : 'giorni'} per evolvere la fiamma`
                      : code === 'pt'
                        ? `Mais ${rem} ${rem === 1 ? 'dia' : 'dias'} para evoluir sua chama`
                        : `${rem} ${rem === 1 ? 'día' : 'días'} más para mejorar tu llama`
              : '',
          cta,
        };
    }
  }

  return {
    title:
      code === 'en'
        ? 'Streak extended!'
        : code === 'fr'
          ? 'Série prolongée !'
          : code === 'de'
            ? 'Serie verlängert!'
            : code === 'it'
              ? 'Serie continuata!'
              : code === 'pt'
                ? 'Série aumentada!'
                : '¡Racha activa!',
    subtitle:
      rem !== null
        ? code === 'en'
          ? `${rem} more ${rem === 1 ? 'day' : 'days'} to upgrade your flame`
          : code === 'fr'
            ? `Encore ${rem} ${rem === 1 ? 'jour' : 'jours'} pour améliorer ta flamme`
            : code === 'de'
              ? `Noch ${rem} ${rem === 1 ? 'Tag' : 'Tage'} bis zur nächsten Flamme`
              : code === 'it'
                ? `Altri ${rem} ${rem === 1 ? 'giorno' : 'giorni'} per evolvere la fiamma`
                : code === 'pt'
                  ? `Mais ${rem} ${rem === 1 ? 'dia' : 'dias'} para evoluir sua chama`
                  : `${rem} ${rem === 1 ? 'día' : 'días'} más para mejorar tu llama`
        : code === 'en'
          ? 'Golden flame at max level'
          : code === 'fr'
            ? 'Flamme dorée au niveau max'
            : code === 'de'
              ? 'Goldene Flamme auf Maximalstufe'
              : code === 'it'
                ? 'Fiamma dorata al livello massimo'
                : code === 'pt'
                  ? 'Chama dourada no nível máximo'
                  : 'Llama dorada al máximo',
    cta,
  };
}

/**
 * Global floating celebration overlay triggered whenever an outfit is added to today:
 * - Animates the streak number rolling from X -> Y (0 -> 1, 1 -> 2, etc.)
 * - Plays a dramatic multi-stage transformation burst with shockwave ring + radial sparks
 *   whenever the flame evolves to a new color tier (0->1, 6->7, 29->30, 49->50, 99->100)
 * - Choreographed multi-beat native iOS Taptic Engine haptics synced to every phase.
 */
export default function StreakCelebrationOverlay() {
  const { language } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [detail, setDetail] = useState<StreakCelebrationDetail | null>(null);
  const [phase, setPhase] = useState<'before' | 'charge' | 'burst'>('before');
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const dismiss = useCallback(() => {
    clearTimers();
    setDetail(null);
    setPhase('before');
  }, [clearTimers]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const onCelebrate = (e: Event) => {
      const payload = (e as CustomEvent<StreakCelebrationDetail>)?.detail;
      if (!payload || typeof payload.nextStreak !== 'number') return;

      clearTimers();
      setDetail(payload);
      setPhase('before');

      // Beat 1: Crisp entry haptic
      try {
        triggerHaptic('light');
      } catch {}

      if (payload.isEvolution) {
        // Evolution choreography: Anticipation charge -> Heavy burst transformation -> Success settle
        const tCharge = window.setTimeout(() => {
          setPhase('charge');
          try {
            triggerHaptic('light');
          } catch {}
        }, 380);

        const tChargeMid = window.setTimeout(() => {
          try {
            triggerHaptic('medium');
          } catch {}
        }, 560);

        const tBurst = window.setTimeout(() => {
          setPhase('burst');
          try {
            triggerHaptic('heavy');
          } catch {}
          launchStreakConfetti({
            isEvolution: true,
            accentColor: getStreakVisualForTier(payload.nextTier).color,
          });
        }, 720);

        const tSettleHaptic = window.setTimeout(() => {
          try {
            triggerHaptic('success');
          } catch {}
        }, 930);

        const tAutoClose = window.setTimeout(() => {
          dismiss();
        }, 4800);

        timersRef.current.push(tCharge, tChargeMid, tBurst, tSettleHaptic, tAutoClose);
      } else {
        // Standard increment choreography: Clean roll + bounce + medium/success haptics
        const tBurst = window.setTimeout(() => {
          setPhase('burst');
          try {
            triggerHaptic('medium');
          } catch {}
          launchStreakConfetti({
            isEvolution: false,
            accentColor: getStreakVisualForTier(payload.nextTier).color,
          });
        }, 440);

        const tSettleHaptic = window.setTimeout(() => {
          try {
            triggerHaptic('success');
          } catch {}
        }, 620);

        const tAutoClose = window.setTimeout(() => {
          dismiss();
        }, 3800);

        timersRef.current.push(tBurst, tSettleHaptic, tAutoClose);
      }
    };

    window.addEventListener('klozet:streak_celebrate', onCelebrate);
    return () => {
      window.removeEventListener('klozet:streak_celebrate', onCelebrate);
      clearTimers();
    };
  }, [clearTimers, dismiss]);

  if (!mounted) return null;

  const isBurst = phase === 'burst';
  const isCharging = phase === 'charge';
  const prevVisual = detail ? getStreakVisualForTier(detail.prevTier) : null;
  const nextVisual = detail ? getStreakVisualForTier(detail.nextTier) : null;
  const activeVisual = isBurst ? nextVisual : prevVisual;
  const copy = detail ? getCelebrationCopy(language, detail) : null;

  return createPortal(
    <AnimatePresence>
      {detail && activeVisual && nextVisual && copy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={copy.title}
          className="fixed inset-0 z-[9995] flex items-center justify-center p-5"
        >
          {/* Frosted Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              try {
                triggerHaptic('light');
              } catch {}
              dismiss();
            }}
            className="fixed inset-0 bg-black/48 backdrop-blur-md"
          />

          {/* Floating Celebration Card */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.12 } }
                : { opacity: 0, scale: 0.94, y: 10, transition: { duration: 0.14, ease: [0.7, 0, 0.84, 0] } }
            }
            transition={{ type: 'spring', stiffness: 420, damping: 26, mass: 0.78 }}
            className="relative z-10 w-full max-w-[330px] rounded-[32px] bg-[var(--card-bg)] border border-[var(--border-color)] shadow-[0_28px_68px_rgba(0,0,0,0.32)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.7)] px-6 pt-7 pb-6 text-center overflow-hidden"
          >
            {/* Close X */}
            <button
              type="button"
              onClick={() => {
                try {
                  triggerHaptic('light');
                } catch {}
                dismiss();
              }}
              aria-label="Cerrar"
              className="absolute top-3.5 right-3.5 w-10 h-10 rounded-full flex items-center justify-center text-[var(--foreground-secondary)] hover:text-[var(--foreground)] hover:bg-[var(--background-secondary)] active:scale-90 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" strokeWidth={2.2} />
            </button>

            {/* Central Flame Transformation Stage */}
            <div className="relative h-[126px] flex items-center justify-center mb-3">
              {/* Evolution Shockwave Ring */}
              {isBurst && !prefersReducedMotion && (
                <motion.span
                  key="shockwave"
                  aria-hidden="true"
                  initial={{ scale: 0.35, opacity: 0.85 }}
                  animate={{ scale: detail.isEvolution ? 2.25 : 1.55, opacity: 0 }}
                  transition={{ duration: detail.isEvolution ? 0.72 : 0.48, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute w-24 h-24 rounded-full border-[3px]"
                  style={{ borderColor: nextVisual.color }}
                />
              )}

              {/* Evolution Radial Sparks */}
              {isBurst && detail.isEvolution && !prefersReducedMotion && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  {SPARK_ANGLES.map((deg, idx) => {
                    const rad = (deg * Math.PI) / 180;
                    const dist = idx % 2 === 0 ? 64 : 50;
                    const tx = Math.cos(rad) * dist;
                    const ty = Math.sin(rad) * dist;
                    return (
                      <motion.span
                        key={deg}
                        aria-hidden="true"
                        initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
                        animate={{ x: tx, y: ty, scale: [0.4, 1.15, 0], opacity: [1, 1, 0] }}
                        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: nextVisual.color }}
                      />
                    );
                  })}
                </div>
              )}

              {/* Soft Radiant Aura Behind Flame (pure radial-gradient — zero WebKit blur tile artifacts) */}
              <motion.span
                aria-hidden="true"
                animate={{
                  opacity: isBurst ? (nextVisual.hasGlow ? 0.36 : 0.2) : isCharging ? 0.18 : 0.08,
                  scale: isBurst ? 1.15 : isCharging ? 0.88 : 0.92,
                }}
                transition={{ duration: 0.35 }}
                className="pointer-events-none absolute w-56 h-56 rounded-full"
                style={{
                  background: `radial-gradient(circle, ${activeVisual.color} 0%, transparent 68%)`,
                }}
              />

              {/* Duo: Flame + Animated Rolling Number */}
              <div className="relative z-10 flex items-center justify-center gap-2">
                {detail.isEvolution && isBurst && (
                  <motion.div
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.5, x: -12 }}
                    animate={{ opacity: 1, scale: 1, x: 0 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 20, delay: 0.06 }}
                    className="shrink-0 -mr-1"
                  >
                    <KloeMascot
                      mood="excited"
                      size="lg"
                      variant="pink"
                      className="!w-[56px] !h-[66px]"
                    />
                  </motion.div>
                )}

                {/* Transforming Flame PNG */}
                <motion.div
                  animate={
                    prefersReducedMotion
                      ? { scale: 1 }
                      : isCharging
                        ? {
                            scale: 0.82,
                            rotate: [-6, 6, -9, 9, 0],
                            transition: { duration: 0.32, ease: 'easeInOut' },
                          }
                        : isBurst
                          ? detail.isEvolution
                            ? {
                                scale: [0.76, 1.38, 0.92, 1.12, 1],
                                rotate: [0, -10, 8, -3, 0],
                                y: [0, -10, 2, -2, 0],
                                transition: { duration: 0.72, ease: [0.22, 1, 0.36, 1] },
                              }
                            : {
                                scaleX: [1, 1.2, 0.94, 1],
                                scaleY: [1, 0.84, 1.14, 1],
                                y: [0, -6, 0],
                                transition: { duration: 0.48, ease: [0.22, 1, 0.36, 1] },
                              }
                          : { scale: 1, rotate: 0, y: 0 }
                  }
                  className="relative flex items-center justify-center"
                >
                  <span
                    aria-hidden="true"
                    className="block w-[68px] h-[78px]"
                    style={{
                      filter: activeVisual.hasGlow ? `drop-shadow(${activeVisual.glowShadow})` : undefined,
                    }}
                  >
                    <motion.span
                      animate={{ backgroundColor: activeVisual.color }}
                      transition={{ duration: 0.35, ease: 'easeInOut' }}
                      className="block w-full h-full"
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
                  </span>
                </motion.div>

                {/* Rolling Puffy Number (X -> Y) */}
                <div className="relative h-[62px] min-w-[46px] flex items-center justify-center overflow-hidden">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={isBurst ? `next-${detail.nextStreak}` : `prev-${detail.prevStreak}`}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { y: 34, opacity: 0, scale: 0.72 }
                      }
                      animate={{ y: 0, opacity: 1, scale: 1 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { y: -32, opacity: 0, scale: 0.76 }
                      }
                      transition={{ type: 'spring', stiffness: 460, damping: 22, mass: 0.72 }}
                      className="text-[52px] font-bold tabular-nums leading-none tracking-tight select-none"
                      style={{
                        color: activeVisual.color,
                        fontFamily: 'var(--font-bubble), ui-rounded, "SF Pro Rounded", sans-serif',
                      }}
                    >
                      {isBurst ? detail.nextStreak : detail.prevStreak}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Celebration Copy */}
            <motion.div
              animate={{ opacity: isBurst ? 1 : 0.45, y: isBurst ? 0 : 4 }}
              transition={{ duration: 0.24 }}
            >
              <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--foreground)] leading-tight">
                {copy.title}
              </h2>
              {copy.subtitle && (
                <p className="mt-1.5 text-[14.5px] font-medium text-[var(--foreground-secondary)] leading-snug">
                  {copy.subtitle}
                </p>
              )}
            </motion.div>

            {/* Dismiss Pill CTA */}
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scaleX: 1.03, scaleY: 0.96 }}
              transition={{ duration: 0.09 }}
              onClick={() => {
                try {
                  triggerHaptic('light');
                } catch {}
                dismiss();
              }}
              className="mt-6 w-full h-12 rounded-full bg-[#FF66C4] hover:bg-[#ED4C9E] text-white font-semibold text-[15px] tracking-[-0.01em] shadow-[0_8px_20px_-6px_rgba(255,102,196,0.5)] transition-colors cursor-pointer touch-manipulation"
            >
              {copy.cta}
            </motion.button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
