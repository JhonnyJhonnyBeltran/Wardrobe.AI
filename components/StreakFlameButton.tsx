'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { supabase } from '@/lib/supabase/client';
import { useUser } from '@/store';
import { haptics } from '@/lib/haptic';
import {
  calculateStreakFromDates,
  formatLocalDateKey,
  getStreakVisual,
} from '@/lib/streak';
import { syncNativeWidget } from '@/lib/widgets/syncWidget';
import { scheduleStreakProtectionNotifications } from '@/lib/notifications/nativeSchedule';

interface StreakFlameButtonProps {
  onOpenCalendarToday: () => void;
}

/**
 * Large Streak Flame reminder pill placed right beside the Closet Kloe banner.
 * - Shows ONLY the large two-tone Flame icon + plain puffy rounded number tightly paired (no "d").
 * - Disabled muted gray when streak === 0 or today has no outfit yet.
 * - Supports instant 1-day gap streak recovery when adding an outfit today.
 * - Arms dynamic native streak protection & recovery notifications automatically.
 * - 6 progressive color tiers: 0 gray, 1+ pink, 7+ red, 30+ green (glow), 50+ blue (glow), 100+ gold (glow).
 */
export default function StreakFlameButton({ onOpenCalendarToday }: StreakFlameButtonProps) {
  const { user } = useUser();
  const prefersReducedMotion = useReducedMotion();
  const [streak, setStreak] = useState(0);
  const [activeToday, setActiveToday] = useState(false);
  const [bounceCount, setBounceCount] = useState(0);

  const loadStreak = useCallback(
    async (triggerBounce = false) => {
      if (!user?.id) return;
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

        setStreak(computed.streak);
        setActiveToday(computed.activeToday);

        // Sync live streak to native iOS widget + server
        syncNativeWidget({
          userId: user.id,
          streak: computed.streak,
          streakActiveToday: computed.activeToday,
          date: todayKey,
        });

        // Arm/update native streak protection & 1-day recovery notifications
        scheduleStreakProtectionNotifications({
          streak: computed.streak,
          activeToday: computed.activeToday,
          canRecover: computed.canRecover,
          recoverableStreak: computed.recoverableStreak,
        });

        let shouldBounce = triggerBounce || computed.recoveredToday;
        try {
          if (sessionStorage.getItem('klozet_streak_bounce') === '1') {
            shouldBounce = true;
            sessionStorage.removeItem('klozet_streak_bounce');
          }
        } catch {}

        if (shouldBounce && computed.activeToday) {
          setBounceCount((c) => c + 1);
          try {
            haptics.notification();
          } catch {}
        }
      } catch (err) {
        console.warn('[StreakFlameButton] Could not load streak:', err);
      }
    },
    [user?.id]
  );

  useEffect(() => {
    loadStreak(false);
  }, [loadStreak]);

  useEffect(() => {
    const onStreakUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ addedToday?: boolean }>)?.detail;
      loadStreak(Boolean(detail?.addedToday));
    };
    window.addEventListener('klozet:streak_updated', onStreakUpdated);
    return () => {
      window.removeEventListener('klozet:streak_updated', onStreakUpdated);
    };
  }, [loadStreak]);

  const visual = getStreakVisual(streak, activeToday);
  const isDisabledVisual = !visual.isLit || streak === 0;

  return (
    <motion.button
      type="button"
      onClick={() => {
        try {
          haptics.tap();
        } catch {}
        onOpenCalendarToday();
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

      {/* Large two-tone Flame Icon with bounce celebration */}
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
        <svg
          viewBox="0 0 24 24"
          className="w-9 h-9 sm:w-10 sm:h-10 transition-colors duration-300"
          aria-hidden="true"
        >
          <path
            d="M12.76 2.38c-.32-.36-.9-.23-1.03.24-.48 1.72-1.46 3.16-2.85 4.44C6.79 8.98 5.25 11.12 5.25 14.1c0 3.92 3.04 7.15 6.75 7.15s6.75-3.23 6.75-7.15c0-3.19-1.89-6.64-4.18-9.36a18.2 18.2 0 0 0-1.81-2.36Z"
            fill={visual.color}
          />
          <path
            d="M12 19.2c-1.76 0-3.1-1.36-3.1-3.12 0-1.38.77-2.46 1.88-3.44.58-.51 1.02-1.1 1.27-1.76.12-.31.55-.35.73-.07.88 1.38 2.32 3.02 2.32 5.27 0 1.76-1.34 3.12-3.1 3.12Z"
            fill={visual.innerColor}
          />
        </svg>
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
  );
}
