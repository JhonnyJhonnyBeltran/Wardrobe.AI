export type StreakTier = 'disabled' | 'pink' | 'red' | 'green' | 'blue' | 'gold';

export interface StreakResult {
  streak: number;
  activeToday: boolean;
  tier: StreakTier;
}

export interface StreakVisual {
  tier: StreakTier;
  isLit: boolean;
  hasGlow: boolean;
  color: string;
  glowShadow: string;
}

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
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
        glowShadow: '0 0 18px rgba(245, 158, 11, 0.72)',
      };
    case 'blue':
      return {
        tier,
        isLit: true,
        hasGlow: true,
        color: '#007AFF',
        glowShadow: '0 0 16px rgba(0, 122, 255, 0.65)',
      };
    case 'green':
      return {
        tier,
        isLit: true,
        hasGlow: true,
        color: '#22C55E',
        glowShadow: '0 0 16px rgba(34, 197, 94, 0.65)',
      };
    case 'red':
      return {
        tier,
        isLit: true,
        hasGlow: false,
        color: '#FF3B30',
        glowShadow: 'none',
      };
    case 'pink':
      return {
        tier,
        isLit: true,
        hasGlow: false,
        color: '#FF66C4',
        glowShadow: 'none',
      };
    case 'disabled':
    default:
      return {
        tier: 'disabled',
        isLit: false,
        hasGlow: false,
        color: '#A1A1AA',
        glowShadow: 'none',
      };
  }
}

/**
 * Calculates consecutive calendar streak ending on `todayKey` (or pending from yesterday).
 * - When today has an outfit: activeToday = true, streak >= 1 (lit in tier color).
 * - When today has NO outfit: activeToday = false (disabled/gray), preserving yesterday's
 *   consecutive count as a reminder or 0 if yesterday was also empty.
 */
export function calculateStreakFromDates(
  rawDates: Array<string | null | undefined>,
  todayKey: string
): StreakResult {
  const datesSet = new Set<string>();
  for (const raw of rawDates) {
    if (!raw || typeof raw !== 'string') continue;
    const clean = raw.split('T')[0].trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
      datesSet.add(clean);
    }
  }

  const activeToday = datesSet.has(todayKey);
  let streak = 0;
  let cursor = activeToday ? todayKey : shiftDateKey(todayKey, -1);

  for (let i = 0; i < 400; i++) {
    if (datesSet.has(cursor)) {
      streak++;
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }

  return {
    streak,
    activeToday,
    tier: resolveStreakTier(streak, activeToday),
  };
}
