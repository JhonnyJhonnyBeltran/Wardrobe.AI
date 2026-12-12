export type StreakTier = 'disabled' | 'pink' | 'red' | 'green' | 'blue' | 'gold';

export interface StreakResult {
  streak: number;
  activeToday: boolean;
  canRecover: boolean;
  recoverableStreak: number;
  recoveredToday: boolean;
  recoveredDateKey: string | null;
  tier: StreakTier;
}

export interface StreakVisual {
  tier: StreakTier;
  isLit: boolean;
  hasGlow: boolean;
  color: string;
  innerColor: string;
  glowShadow: string;
}

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function resolveStreakTier(streak: number, activeToday: boolean): StreakTier {
  if (!activeToday || streak <= 0) return 'disabled';
  if (streak >= 100) return 'gold';
  if (streak >= 50) return 'blue';
  if (streak >= 30) return 'green';
  if (streak >= 7) return 'red';
  return 'pink';
}

export function getStreakVisual(streak: number, activeToday: boolean): StreakVisual {
  const tier = resolveStreakTier(streak, activeToday);
  switch (tier) {
    case 'gold':
      return {
        tier,
        isLit: true,
        hasGlow: true,
        color: '#F59E0B',
        innerColor: '#FDE68A',
        glowShadow: '0 0 18px rgba(245, 158, 11, 0.72)',
      };
    case 'blue':
      return {
        tier,
        isLit: true,
        hasGlow: true,
        color: '#007AFF',
        innerColor: '#7CC4FF',
        glowShadow: '0 0 16px rgba(0, 122, 255, 0.65)',
      };
    case 'green':
      return {
        tier,
        isLit: true,
        hasGlow: true,
        color: '#22C55E',
        innerColor: '#86EFAC',
        glowShadow: '0 0 16px rgba(34, 197, 94, 0.65)',
      };
    case 'red':
      return {
        tier,
        isLit: true,
        hasGlow: false,
        color: '#FF3B30',
        innerColor: '#FF8A80',
        glowShadow: 'none',
      };
    case 'pink':
      return {
        tier,
        isLit: true,
        hasGlow: false,
        color: '#FF66C4',
        innerColor: '#FFB3E2',
        glowShadow: 'none',
      };
    case 'disabled':
    default:
      return {
        tier: 'disabled',
        isLit: false,
        hasGlow: false,
        color: '#A1A1AA',
        innerColor: '#D4D4D8',
        glowShadow: 'none',
      };
  }
}

function countConsecutiveBackwards(datesSet: Set<string>, startKey: string): number {
  let count = 0;
  let cursor = startKey;
  for (let i = 0; i < 400; i++) {
    if (datesSet.has(cursor)) {
      count++;
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }
  return count;
}

/**
 * Calculates consecutive calendar streak with 1-day gap recovery:
 * - Includes any persisted `recoveredDates` (previously rescued 1-day gaps).
 * - If today has an outfit AND yesterday was missed (only 1 day in between) AND 2 days ago had an outfit:
 *   automatically bridges yesterday to rescue the full streak immediately!
 * - If today has NO outfit AND yesterday was missed AND 2 days ago had an outfit:
 *   marks `canRecover = true` and exposes `recoverableStreak` so UI & notifications invite recovery today.
 */
export function calculateStreakFromDates(
  rawDates: Array<string | null | undefined>,
  todayKey: string,
  recoveredDates: Array<string | null | undefined> = []
): StreakResult {
  const datesSet = new Set<string>();
  const addClean = (raw?: string | null) => {
    if (!raw || typeof raw !== 'string') return;
    const clean = raw.split('T')[0].trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
      datesSet.add(clean);
    }
  };

  for (const raw of rawDates) addClean(raw);
  for (const rec of recoveredDates) addClean(rec);

  const yesterdayKey = shiftDateKey(todayKey, -1);
  const twoDaysAgoKey = shiftDateKey(todayKey, -2);
  const activeToday = datesSet.has(todayKey);

  // Case 1: User already added today's outfit
  if (activeToday) {
    let recoveredToday = false;
    let recoveredDateKey: string | null = null;

    // 1-day gap automatic rescue: today is set, yesterday was empty, 2 days ago was set
    if (!datesSet.has(yesterdayKey) && datesSet.has(twoDaysAgoKey)) {
      datesSet.add(yesterdayKey);
      recoveredToday = true;
      recoveredDateKey = yesterdayKey;
    }

    const streak = countConsecutiveBackwards(datesSet, todayKey);
    return {
      streak,
      activeToday: true,
      canRecover: false,
      recoverableStreak: 0,
      recoveredToday,
      recoveredDateKey,
      tier: resolveStreakTier(streak, true),
    };
  }

  // Case 2: Today not added yet, yesterday WAS active -> streak alive pending today
  if (datesSet.has(yesterdayKey)) {
    const pendingStreak = countConsecutiveBackwards(datesSet, yesterdayKey);
    return {
      streak: pendingStreak,
      activeToday: false,
      canRecover: false,
      recoverableStreak: 0,
      recoveredToday: false,
      recoveredDateKey: null,
      tier: 'disabled',
    };
  }

  // Case 3: Only 1 day passed in between (yesterday empty, 2 days ago active) -> RECOVERABLE TODAY!
  if (datesSet.has(twoDaysAgoKey)) {
    const priorStreak = countConsecutiveBackwards(datesSet, twoDaysAgoKey);
    return {
      streak: 0,
      activeToday: false,
      canRecover: true,
      recoverableStreak: priorStreak,
      recoveredToday: false,
      recoveredDateKey: null,
      tier: 'disabled',
    };
  }

  // Case 4: No recent activity
  return {
    streak: 0,
    activeToday: false,
    canRecover: false,
    recoverableStreak: 0,
    recoveredToday: false,
    recoveredDateKey: null,
    tier: 'disabled',
  };
}


export const STREAK_MILESTONES: Array<{ days: number; tier: StreakTier }> = [
  { days: 1, tier: 'pink' },
  { days: 7, tier: 'red' },
  { days: 30, tier: 'green' },
  { days: 50, tier: 'blue' },
  { days: 100, tier: 'gold' },
];

export function getNextStreakMilestone(
  streak: number
): { nextMilestone: number; daysRemaining: number; nextTier: StreakTier } | null {
  for (const m of STREAK_MILESTONES) {
    if (streak < m.days) {
      return {
        nextMilestone: m.days,
        daysRemaining: m.days - streak,
        nextTier: m.tier,
      };
    }
  }
  return null;
}

export function getStreakVisualForTier(tier: StreakTier): StreakVisual {
  switch (tier) {
    case 'gold':
      return getStreakVisual(100, true);
    case 'blue':
      return getStreakVisual(50, true);
    case 'green':
      return getStreakVisual(30, true);
    case 'red':
      return getStreakVisual(7, true);
    case 'pink':
      return getStreakVisual(1, true);
    case 'disabled':
    default:
      return getStreakVisual(0, false);
  }
}
