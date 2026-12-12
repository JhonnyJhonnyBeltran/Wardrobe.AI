export type StreakTier = 'disabled' | 'pink' | 'red' | 'green' | 'blue' | 'gold';

export interface StreakResult {
  streak: number;
  activeToday: boolean;
  inGraceWindow: boolean;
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

/**
 * Counts consecutive active outfit days backwards from `startKey`.
 * Dates in `bridgeSet` (rescued 24h grace days) preserve continuity without adding phantom days.
 */
function countConsecutiveBackwards(
  outfitSet: Set<string>,
  bridgeSet: Set<string>,
  startKey: string
): number {
  let count = 0;
  let cursor = startKey;
  for (let i = 0; i < 420; i++) {
    if (outfitSet.has(cursor)) {
      count++;
      cursor = shiftDateKey(cursor, -1);
    } else if (bridgeSet.has(cursor)) {
      // Rescued grace day: bridges continuity without awarding an unearned extra day
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }
  return count;
}

/**
 * Calculates consecutive calendar streak with a full 24-hour EXTRA GRACE WINDOW:
 * - Day 1 (today not added yet, yesterday active): streak stays alive (gray/pending), emotional reminders fire.
 * - Day 2 (yesterday missed completely, 2 days ago active): streak is KEPT ALIVE for 24 extra hours
 *   (`streak = priorStreak`, `inGraceWindow = true`, `canRecover = true`, gray/frozen until today's outfit is added).
 * - Adding an outfit on Day 2 immediately bridges yesterday (persisted in `streak_recovered_dates`)
 *   and revives the streak cleanly (`priorStreak -> priorStreak + 1`).
 * - Missing 2 consecutive full days expires the grace window (`streak = 0`).
 */
export function calculateStreakFromDates(
  rawDates: Array<string | null | undefined>,
  todayKey: string,
  recoveredDates: Array<string | null | undefined> = []
): StreakResult {
  const outfitSet = new Set<string>();
  const bridgeSet = new Set<string>();

  const parseClean = (raw?: string | null): string | null => {
    if (!raw || typeof raw !== 'string') return null;
    const clean = raw.split('T')[0].trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : null;
  };

  for (const raw of rawDates) {
    const clean = parseClean(raw);
    if (clean) outfitSet.add(clean);
  }
  for (const rec of recoveredDates) {
    const clean = parseClean(rec);
    if (clean && !outfitSet.has(clean)) bridgeSet.add(clean);
  }

  const yesterdayKey = shiftDateKey(todayKey, -1);
  const twoDaysAgoKey = shiftDateKey(todayKey, -2);
  const activeToday = outfitSet.has(todayKey);

  // Case 1: User already added today's outfit
  if (activeToday) {
    let recoveredToday = false;
    let recoveredDateKey: string | null = null;

    // 24h extra grace rescue: today is set, yesterday was missed, 2 days ago was active
    if (!outfitSet.has(yesterdayKey) && !bridgeSet.has(yesterdayKey) && outfitSet.has(twoDaysAgoKey)) {
      bridgeSet.add(yesterdayKey);
      recoveredToday = true;
      recoveredDateKey = yesterdayKey;
    }

    const streak = countConsecutiveBackwards(outfitSet, bridgeSet, todayKey);
    return {
      streak,
      activeToday: true,
      inGraceWindow: false,
      canRecover: false,
      recoverableStreak: 0,
      recoveredToday,
      recoveredDateKey,
      tier: resolveStreakTier(streak, true),
    };
  }

  // Case 2: Today not added yet, yesterday WAS active -> streak alive pending today
  if (outfitSet.has(yesterdayKey)) {
    const pendingStreak = countConsecutiveBackwards(outfitSet, bridgeSet, yesterdayKey);
    return {
      streak: pendingStreak,
      activeToday: false,
      inGraceWindow: false,
      canRecover: false,
      recoverableStreak: 0,
      recoveredToday: false,
      recoveredDateKey: null,
      tier: 'disabled',
    };
  }

  // Case 3: Missed yesterday, 2 days ago WAS active -> 24-HOUR EXTRA GRACE WINDOW!
  // Keeps streak count alive for 24 extra hours so adding an outfit today revives it seamlessly.
  if (outfitSet.has(twoDaysAgoKey)) {
    const preservedStreak = countConsecutiveBackwards(outfitSet, bridgeSet, twoDaysAgoKey);
    return {
      streak: preservedStreak,
      activeToday: false,
      inGraceWindow: true,
      canRecover: true,
      recoverableStreak: preservedStreak,
      recoveredToday: false,
      recoveredDateKey: null,
      tier: 'disabled',
    };
  }

  // Case 4: Missed 2+ full consecutive days -> reset to 0
  return {
    streak: 0,
    activeToday: false,
    inGraceWindow: false,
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
