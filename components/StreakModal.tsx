'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import KloeMascot from '@/components/KloeMascot';
import { getNextStreakMilestone, getStreakVisual } from '@/lib/streak';
import { triggerHaptic } from '@/lib/haptic';
import { useTranslation } from '@/lib/i18n';

interface StreakModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddTodayOutfit: () => void;
  streak: number;
  activeToday: boolean;
  canRecover: boolean;
  recoverableStreak: number;
}

function getStreakModalCopy(
  lang: string,
  params: {
    streak: number;
    activeToday: boolean;
    canRecover: boolean;
    recoverableStreak: number;
    daysRemaining: number | null;
  }
) {
  const code = (lang || 'es').toLowerCase().slice(0, 2);
  const { streak, activeToday, canRecover, recoverableStreak, daysRemaining } = params;

  const isEn = code === 'en';
  const isFr = code === 'fr';
  const isDe = code === 'de';
  const isIt = code === 'it';
  const isPt = code === 'pt';

  // CTA button text
  const ctaAdd = isEn
    ? 'Add outfit for today'
    : isFr
      ? 'Ajouter un outfit pour aujourd’hui'
      : isDe
        ? 'Outfit für heute hinzufügen'
        : isIt
          ? 'Aggiungi outfit per oggi'
          : isPt
            ? 'Adicionar outfit para hoje'
            : 'Añadir outfit para hoy';

  const ctaTomorrow = isEn
    ? 'Lock in tomorrow’s streak'
    : isFr
      ? 'Assure ta série pour demain'
      : isDe
        ? 'Sichere deine Serie für morgen'
        : isIt
          ? 'Assicura la serie per domani'
          : isPt
            ? 'Garante a tua série para amanhã'
            : 'Asegura tu racha para mañana';

  const ctaLabel = activeToday ? ctaTomorrow : ctaAdd;

  // 24h extra grace window recovery available
  if (canRecover && recoverableStreak > 0) {
    if (isEn) {
      return {
        title: '💔 24h extra to save your streak!',
        subtitle: `I’ll give you your ${recoverableStreak}-day streak back if you add an outfit today 🥺`,
        cta: ctaAdd,
      };
    }
    if (isFr) {
      return {
        title: '💔 24h en plus pour sauver ta série !',
        subtitle: `Je te rends ta série de ${recoverableStreak} jours si tu ajoutes un outfit aujourd’hui 🥺`,
        cta: ctaAdd,
      };
    }
    if (isDe) {
      return {
        title: '💔 24h extra für deine Serie!',
        subtitle: `Ich gebe dir deine ${recoverableStreak} Tage zurück, wenn du heute ein Outfit hinzufügst 🥺`,
        cta: ctaAdd,
      };
    }
    if (isIt) {
      return {
        title: '💔 24h extra per salvare la tua serie!',
        subtitle: `Ti ridò i tuoi ${recoverableStreak} giorni se aggiungi un outfit oggi 🥺`,
        cta: ctaAdd,
      };
    }
    if (isPt) {
      return {
        title: '💔 24h extra para salvar a tua série!',
        subtitle: `Devolvo-te os teus ${recoverableStreak} dias se adicionares um outfit hoje 🥺`,
        cta: ctaAdd,
      };
    }
    return {
      title: '💔 ¡24h extra para salvar tu racha!',
      subtitle: `Te devolveré tu racha de ${recoverableStreak} ${recoverableStreak === 1 ? 'día' : 'días'} si añades un outfit hoy 🥺`,
      cta: ctaAdd,
    };
  }

  // Zero streak
  if (streak === 0) {
    if (isEn) {
      return {
        title: 'Start your streak',
        subtitle: 'Add an outfit for today to light up your flame.',
        cta: ctaAdd,
      };
    }
    if (isFr) {
      return {
        title: 'Commence ta série',
        subtitle: 'Ajoute une tenue aujourd’hui pour allumer ta flamme.',
        cta: ctaAdd,
      };
    }
    if (isDe) {
      return {
        title: 'Starte deine Serie',
        subtitle: 'Füge heute ein Outfit hinzu, um deine Flamme zu entfachen.',
        cta: ctaAdd,
      };
    }
    if (isIt) {
      return {
        title: 'Inizia la tua serie',
        subtitle: 'Aggiungi un outfit per oggi per accendere la tua fiamma.',
        cta: ctaAdd,
      };
    }
    if (isPt) {
      return {
        title: 'Começa a tua série',
        subtitle: 'Adiciona um outfit para hoje para acender a tua chama.',
        cta: ctaAdd,
      };
    }
    return {
      title: 'Comienza tu racha',
      subtitle: 'Añade un outfit para hoy y enciende tu llama.',
      cta: ctaAdd,
    };
  }

  // Has streak (active or pending today)
  if (daysRemaining === null) {
    if (isEn) {
      return {
        title: 'Keep your streak going',
        subtitle: 'Golden flame unlocked at maximum level.',
        cta: ctaLabel,
      };
    }
    if (isFr) {
      return {
        title: 'Continue ta série',
        subtitle: 'Flamme dorée débloquée au niveau maximum.',
        cta: ctaLabel,
      };
    }
    if (isDe) {
      return {
        title: 'Bleib bei deiner Serie',
        subtitle: 'Goldene Flamme auf höchster Stufe erreicht.',
        cta: ctaLabel,
      };
    }
    if (isIt) {
      return {
        title: 'Continua la tua serie',
        subtitle: 'Fiamma dorata sbloccata al livello massimo.',
        cta: ctaLabel,
      };
    }
    if (isPt) {
      return {
        title: 'Continua a tua série',
        subtitle: 'Chama dourada desbloqueada no nível máximo.',
        cta: ctaLabel,
      };
    }
    return {
      title: 'Sigue con tu racha',
      subtitle: 'Has alcanzado la llama dorada al máximo nivel.',
      cta: ctaLabel,
    };
  }

  if (isEn) {
    return {
      title: 'Keep your streak going',
      subtitle: `${daysRemaining} more ${daysRemaining === 1 ? 'day' : 'days'} to upgrade your flame`,
      cta: ctaLabel,
    };
  }
  if (isFr) {
    return {
      title: 'Continue ta série',
      subtitle: `Encore ${daysRemaining} ${daysRemaining === 1 ? 'jour' : 'jours'} pour améliorer ta flamme`,
      cta: ctaLabel,
    };
  }
  if (isDe) {
    return {
      title: 'Bleib bei deiner Serie',
      subtitle: `Noch ${daysRemaining} ${daysRemaining === 1 ? 'Tag' : 'Tage'} bis zur nächsten Flamme`,
      cta: ctaLabel,
    };
  }
  if (isIt) {
    return {
      title: 'Continua la tua serie',
      subtitle: `Ancora ${daysRemaining} ${daysRemaining === 1 ? 'giorno' : 'giorni'} per migliorare la tua fiamma`,
      cta: ctaLabel,
    };
  }
  if (isPt) {
    return {
      title: 'Continua a tua série',
      subtitle: `Mais ${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'} para melhorar a tua chama`,
      cta: ctaLabel,
    };
  }
  return {
    title: 'Sigue con tu racha',
    subtitle: `${daysRemaining} ${daysRemaining === 1 ? 'día' : 'días'} más para mejorar tu llama`,
    cta: ctaLabel,
  };
}

/**
 * Floating centered Streak Modal opened when tapping the flame in /closet.
 * - Kloe blinking & moving gently alongside the floating Flame PNG + puffy streak number.
 * - Dynamic message: "Comienza tu racha" (0) or "Sigue con tu racha · X días más para mejorar tu llama".
 * - Top-right X close button + solid Klozet pink CTA opening Calendar on today.
 */
export default function StreakModal({
  isOpen,
  onClose,
  onAddTodayOutfit,
  streak,
  activeToday,
  canRecover,
  recoverableStreak,
}: StreakModalProps) {
  const { language } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    try {
      triggerHaptic('light');
    } catch {}

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!mounted) return null;

  const visual = getStreakVisual(streak, activeToday);
  const nextInfo = getNextStreakMilestone(streak);
  const copy = getStreakModalCopy(language, {
    streak,
    activeToday,
    canRecover,
    recoverableStreak,
    daysRemaining: nextInfo ? nextInfo.daysRemaining : null,
  });

  const displayCount = canRecover && recoverableStreak > 0 ? recoverableStreak : streak;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={copy.title}
          className="fixed inset-0 z-[9990] flex items-center justify-center p-5"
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
              onClose();
            }}
            className="fixed inset-0 bg-black/45 backdrop-blur-md"
          />

          {/* Floating Centered Card */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.1 } }
                : { opacity: 0, scale: 0.94, y: 8, transition: { duration: 0.13, ease: [0.7, 0, 0.84, 0] } }
            }
            transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.78 }}
            className="relative z-10 w-full max-w-[340px] rounded-[32px] bg-[var(--card-bg)] border border-[var(--border-color)] shadow-[0_24px_60px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.65)] px-6 pt-7 pb-6 text-center overflow-hidden"
          >
            {/* Top-right Close Button (44x44 Fitts's law target) */}
            <button
              type="button"
              onClick={() => {
                try {
                  triggerHaptic('light');
                } catch {}
                onClose();
              }}
              aria-label="Cerrar"
              className="absolute top-3 right-3 w-11 h-11 rounded-full flex items-center justify-center text-[var(--foreground-secondary)] hover:text-[var(--foreground)] hover:bg-[var(--background-secondary)] active:scale-90 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" strokeWidth={2.2} />
            </button>

            {/* Animated Duo Stage: Blinking/Moving Kloe + Floating Flame + Puffy Number */}
            <div className="mt-2 mb-5 flex items-center justify-center gap-4">
              {/* Kloe blinking & gently bobbing */}
              <motion.div
                animate={
                  prefersReducedMotion
                    ? undefined
                    : {
                        y: [0, -5, 0],
                        rotate: [0, -2.5, 2, 0],
                      }
                }
                transition={{
                  duration: 3.4,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="shrink-0"
              >
                <KloeMascot
                  mood={activeToday ? 'excited' : 'happy'}
                  size="xl"
                  variant="pink"
                  interactive={true}
                  className="!w-[72px] !h-[84px]"
                />
              </motion.div>

              {/* Floating Flame PNG + Puffy Rounded Number */}
              <motion.div
                animate={
                  prefersReducedMotion
                    ? undefined
                    : {
                        y: [0, -7, 0],
                      }
                }
                transition={{
                  duration: 2.6,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="relative flex items-center justify-center gap-1"
              >
                {visual.hasGlow && (
                  <motion.span
                    aria-hidden="true"
                    animate={prefersReducedMotion ? undefined : { opacity: [0.18, 0.34, 0.18], scale: [0.96, 1.06, 0.96] }}
                    transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                    className="pointer-events-none absolute w-40 h-40 rounded-full"
                    style={{
                      background: `radial-gradient(circle, ${visual.color} 0%, transparent 68%)`,
                    }}
                  />
                )}
                <span
                  aria-hidden="true"
                  className="relative z-10 block w-[58px] h-[66px]"
                  style={{
                    filter: visual.hasGlow ? `drop-shadow(${visual.glowShadow})` : undefined,
                  }}
                >
                  <motion.span
                    animate={{ backgroundColor: visual.color }}
                    transition={{ duration: 0.4 }}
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
                <span
                  className="relative z-10 -ml-1 text-[44px] font-bold tabular-nums leading-none tracking-tight select-none"
                  style={{
                    color: visual.color,
                    fontFamily: 'var(--font-bubble), ui-rounded, "SF Pro Rounded", sans-serif',
                  }}
                >
                  {displayCount}
                </span>
              </motion.div>
            </div>

            {/* Clean Copy */}
            <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--foreground)] leading-tight">
              {copy.title}
            </h2>
            <p className="mt-2 text-[14.5px] font-medium text-[var(--foreground-secondary)] leading-snug px-2">
              {copy.subtitle}
            </p>

            {/* Primary CTA -> Opens Calendar with Today (or Tomorrow to lock in streak if today is done) */}
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scaleX: 1.03, scaleY: 0.96 }}
              transition={{ duration: 0.09 }}
              onClick={() => {
                try {
                  triggerHaptic('medium');
                } catch {}
                onClose();
                if (activeToday) {
                  onAddTodayOutfit();
                  window.setTimeout(() => {
                    window.dispatchEvent(new CustomEvent('klozet:open_calendar_tomorrow'));
                  }, 120);
                } else {
                  onAddTodayOutfit();
                }
              }}
              className="mt-6 w-full h-12 rounded-full bg-[#FF66C4] hover:bg-[#ED4C9E] text-white font-semibold text-[15px] tracking-[-0.01em] shadow-[0_8px_20px_-6px_rgba(255,102,196,0.55)] transition-colors cursor-pointer touch-manipulation"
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
