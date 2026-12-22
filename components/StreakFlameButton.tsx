'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { supabase } from '@/lib/supabase/client';
import { useUser } from '@/store';
import { useFocusRefetch } from '@/hooks/useFocusRefetch';
import { haptics, triggerHaptic } from '@/lib/haptic';
import {
  calculateStreakFromDates,
  formatLocalDateKey,
  getStreakVisual,
  resolveStreakTier,
  type StreakTier,
} from '@/lib/streak';
import { syncNativeWidget } from '@/lib/widgets/syncWidget';
import { syncOfflineVaultSection } from '@/lib/offline/syncOfflineVault';
import { scheduleStreakProtectionNotifications } from '@/lib/notifications/nativeSchedule';
import StreakModal from '@/components/StreakModal';
import type { StreakCelebrationDetail } from '@/components/StreakCelebrationOverlay';

interface StreakFlameButtonProps {
  onOpenCalendarToday: () => void;
}

/**
 * Large Streak Flame reminder pill placed right beside the Closet Kloe banner.
 * - Tapping opens the floating StreakModal (blinking Kloe + floating flame + add today CTA).
 * - Shows ONLY the large exact Flame PNG + plain puffy rounded number tightly paired (no "d").
 * - Disabled muted gray when streak === 0 or today has no outfit yet.
 * - Supports instant 1-day gap streak recovery + celebratory evolution overlay with haptics.
 */
export default function StreakFlameButton({ onOpenCalendarToday }: StreakFlameButtonProps) {
  const { user } = useUser();
  const prefersReducedMotion = useReducedMotion();
  const [streak, setStreak] = useState(0);
  const [activeToday, setActiveToday] = useState(false);
  const [canRecover, setCanRecover] = useState(false);
  const [recoverableStreak, setRecoverableStreak] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [bounceCount, setBounceCount] = useState(0);

  const prevStateRef = useRef<{
    loaded: boolean;
    streak: number;
    activeToday: boolean;
    tier: StreakTier;
    canRecover: boolean;
  }>({
    loaded: false,
    streak: 0,
    activeToday: false,
    tier: 'disabled',
    canRecover: false,
  });

  const loadStreak = useCallback(
    async (options?: { addedToday?: boolean; wasInactiveToday?: boolean }) => {
      if (!user?.id) return;
      const cacheKey = `klozet_streak_cache_${user.id}`;
      // Hydrate synchronously from localStorage so offline mode never resets streak to 0
      try {
        const raw = localStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.streak === 'number') {
            const todayKey = formatLocalDateKey(new Date());
            const isSameDay = parsed.date === todayKey;
            setStreak(parsed.streak);
            setActiveToday(isSameDay ? Boolean(parsed.activeToday) : false);
            setCanRecover(Boolean(parsed.canRecover));
            setRecoverableStreak(typeof parsed.recoverableStreak === 'number' ? parsed.recoverableStreak : 0);
          }
        }
      } catch {}

      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      try {
        const [{ data, error }, { data: prof }] = await Promise.all([
          (supabase as any)
            .from('calendar_outfits')
            .select('date')
            .eq('user_id', user.id)
            .order('date', { ascending: false })
            .limit(365),
          (supabase as any)
            .from('profiles')
            .select('notification_preferences')
            .eq('id', user.id)
            .maybeSingle(),
        ]);

        if (error) return;

        const prefs =
          prof?.notification_preferences && typeof prof.notification_preferences === 'object'
            ? prof.notification_preferences
            : {};
        const recoveredDates: string[] = Array.isArray(prefs.streak_recovered_dates)
          ? prefs.streak_recovered_dates
          : [];

        const todayKey = formatLocalDateKey(new Date());
        const dates = (data || []).map((row: any) => row?.date).filter(Boolean);
        const computed = calculateStreakFromDates(dates, todayKey, recoveredDates);

        // If user just bridged a 1-day missed gap by adding today's outfit, persist the rescued bridge date
        if (
          computed.recoveredToday &&
          computed.recoveredDateKey &&
          !recoveredDates.includes(computed.recoveredDateKey)
        ) {
          const updatedRecovered = [...recoveredDates, computed.recoveredDateKey].slice(-30);
          (supabase as any)
            .from('profiles')
            .update({
              notification_preferences: {
                ...prefs,
                streak_recovered_dates: updatedRecovered,
              },
            })
            .eq('id', user.id)
            .then(() => {})
            .catch(() => {});
        }

        const prev = prevStateRef.current;

        setStreak(computed.streak);
        setActiveToday(computed.activeToday);
        setCanRecover(computed.canRecover);
        setRecoverableStreak(computed.recoverableStreak);

        const isStreakLost =
          !computed.activeToday &&
          (computed.canRecover || (dates.length > 0 && computed.streak === 0));

        let daysSinceLastOutfit = 0;
        if (!computed.activeToday && dates.length > 0) {
          const pastDates = dates.filter((d: string) => d <= todayKey).sort();
          const latestPast = pastDates[pastDates.length - 1];
          if (latestPast) {
            const diffMs =
              new Date(`${todayKey}T00:00:00Z`).getTime() -
              new Date(`${latestPast}T00:00:00Z`).getTime();
            daysSinceLastOutfit = Math.max(0, Math.round(diffMs / 86400000));
          }
        }

        // Sync live streak to native iOS widget + server + Offline Vault
        syncNativeWidget({
          userId: user.id,
          streak: computed.streak,
          streakActiveToday: computed.activeToday,
          streakLost: isStreakLost,
          daysSinceLastOutfit,
          date: todayKey,
        });
        try {
          localStorage.setItem(
            cacheKey,
            JSON.stringify({
              streak: computed.streak,
              activeToday: computed.activeToday,
              canRecover: computed.canRecover,
              recoverableStreak: computed.recoverableStreak,
              date: todayKey,
            })
          );
        } catch {}

        syncOfflineVaultSection('streak', {
          streak: computed.streak,
          activeToday: computed.activeToday,
          tier: computed.tier,
        });

        // Arm/update native streak protection & 1-day recovery notifications
        scheduleStreakProtectionNotifications({
          streak: computed.streak,
          activeToday: computed.activeToday,
          canRecover: computed.canRecover,
          recoverableStreak: computed.recoverableStreak,
        });

        const justActivatedToday =
          Boolean(options?.addedToday) &&
          computed.activeToday &&
          (options?.wasInactiveToday || (prev.loaded && !prev.activeToday));

        if (justActivatedToday) {
          const wasGraceRecovery = computed.recoveredToday || prev.canRecover;
          const prevStreakNum = prev.loaded
            ? prev.streak
            : Math.max(0, computed.streak - 1);
          const prevTierVal: StreakTier =
            wasGraceRecovery || prevStreakNum === 0
              ? 'disabled'
              : resolveStreakTier(prevStreakNum, true);
          const nextTierVal = computed.tier;
          const isEvolution =
            wasGraceRecovery || (prevTierVal !== nextTierVal && computed.streak > 0);

          const celebrationDetail: StreakCelebrationDetail = {
            prevStreak: prevStreakNum,
            nextStreak: computed.streak,
            prevTier: prevTierVal,
            nextTier: nextTierVal,
            isEvolution,
            recovered: wasGraceRecovery,
          };

          window.dispatchEvent(
            new CustomEvent('klozet:streak_celebrate', { detail: celebrationDetail })
          );
        }

        prevStateRef.current = {
          loaded: true,
          streak: computed.streak,
          activeToday: computed.activeToday,
          tier: computed.tier,
          canRecover: computed.canRecover,
        };

        let shouldBounce = Boolean(options?.addedToday) || computed.recoveredToday;
        try {
          if (sessionStorage.getItem('klozet_streak_bounce') === '1') {
            shouldBounce = true;
            sessionStorage.removeItem('klozet_streak_bounce');
          }
        } catch {}

        if (shouldBounce && computed.activeToday) {
          setBounceCount((c) => c + 1);
          if (!justActivatedToday) {
            try {
              haptics.notification();
            } catch {}
          }
        }
      } catch (err) {
        console.warn('[StreakFlameButton] Could not load streak:', err);
      }
    },
    [user?.id]
  );

  useEffect(() => {
    loadStreak();
  }, [loadStreak]);

  // Auto-recover streak when network returns
  useFocusRefetch(() => {
    loadStreak();
  }, [loadStreak]);

  useEffect(() => {
    const onStreakUpdated = (e: Event) => {
      const detail = (
        e as CustomEvent<{ addedToday?: boolean; wasInactiveToday?: boolean }>
      )?.detail;
      loadStreak({
        addedToday: Boolean(detail?.addedToday),
        wasInactiveToday: Boolean(detail?.wasInactiveToday),
      });
    };
    window.addEventListener('klozet:streak_updated', onStreakUpdated);
    return () => {
      window.removeEventListener('klozet:streak_updated', onStreakUpdated);
    };
  }, [loadStreak]);

  const visual = getStreakVisual(streak, activeToday);
  const isDisabledVisual = !visual.isLit || streak === 0;

  return (
    <>
      <motion.button
        type="button"
        onClick={() => {
          try {
            triggerHaptic('light');
          } catch {}
          setIsModalOpen(true);
        }}
        whileTap={prefersReducedMotion ? undefined : { scaleX: 1.07, scaleY: 0.93 }}
        transition={{ duration: 0.09, ease: [0.32, 0.72, 0, 1] }}
        aria-label={`Racha actual: ${streak}`}
        className={`relative shrink-0 h-[78px] sm:h-[84px] min-w-[78px] sm:min-w-[92px] px-3.5 sm:px-4 rounded-full flex items-center justify-center gap-0.5 cursor-pointer touch-manipulation select-none transition-colors duration-200 border ${
          isDisabledVisual
            ? 'bg-[var(--background-secondary)] border-[var(--border-color)] opacity-75'
            : 'bg-[var(--card-bg)] border-[var(--border-color)] shadow-[var(--shadow-card)]'
        }`}
      >
        {/* Subtle luminous halo when >= 30 days */}
        {visual.hasGlow && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1.5 rounded-full opacity-25 blur-md"
            style={{ backgroundColor: visual.color }}
          />
        )}

        {/* Exact Flame PNG silhouette tinted to active tier color with bounce celebration */}
        <motion.span
          key={`flame-bounce-${bounceCount}`}
          initial={false}
          animate={
            bounceCount > 0 && !prefersReducedMotion
              ? {
                  scale: [1, 1.38, 0.86, 1.18, 0.96, 1],
                  y: [0, -7, 2, -3, 0],
                  rotate: [0, -10, 8, -4, 0],
                }
              : { scale: 1, y: 0, rotate: 0 }
          }
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 inline-flex items-center justify-center"
          style={{
            filter: visual.hasGlow ? `drop-shadow(${visual.glowShadow})` : undefined,
          }}
        >
          <span
            aria-hidden="true"
            className="block w-9 h-9 sm:w-10 sm:h-10 transition-colors duration-300"
            style={{
              backgroundColor: visual.color,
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
        </motion.span>

        {/* Plain puffy rounded number tightly paired with flame */}
        <motion.span
          key={`streak-num-${streak}-${bounceCount}`}
          initial={bounceCount > 0 && !prefersReducedMotion ? { scale: 0.75, opacity: 0.4 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 460, damping: 20 }}
          className="relative z-10 -ml-0.5 text-[25px] sm:text-[28px] font-bold tabular-nums leading-none tracking-tight"
          style={{
            color: visual.color,
            fontFamily: 'var(--font-bubble), ui-rounded, "SF Pro Rounded", sans-serif',
          }}
        >
          {streak}
        </motion.span>
      </motion.button>

      {/* Floating Streak Modal with blinking Kloe + floating Flame + Add Today CTA */}
      <StreakModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAddTodayOutfit={onOpenCalendarToday}
        streak={streak}
        activeToday={activeToday}
        canRecover={canRecover}
        recoverableStreak={recoverableStreak}
      />
    </>
  );
}
