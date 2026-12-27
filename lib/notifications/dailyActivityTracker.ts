'use client';

export type DailyActivityType =
  | 'openedApp'
  | 'liked'
  | 'uploadedGarment'
  | 'createdOutfit'
  | 'addedToCalendar';

export interface DailyActivitySnapshot {
  date: string; // YYYY-MM-DD (local)
  openedApp: boolean;
  liked: boolean;
  uploadedGarment: boolean;
  createdOutfit: boolean;
  addedToCalendar: boolean;
}

const STORAGE_KEY = 'klozet_daily_activity_v1';

export function getLocalDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

function createEmptySnapshot(dateKey = getLocalDateKey()): DailyActivitySnapshot {
  return {
    date: dateKey,
    openedApp: false,
    liked: false,
    uploadedGarment: false,
    createdOutfit: false,
    addedToCalendar: false,
  };
}

export function getTodayActivitySnapshot(): DailyActivitySnapshot {
  const today = getLocalDateKey();
  if (typeof window === 'undefined') return createEmptySnapshot(today);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptySnapshot(today);
    const parsed = JSON.parse(raw) as Partial<DailyActivitySnapshot>;
    if (parsed?.date !== today) {
      return createEmptySnapshot(today);
    }
    return {
      date: today,
      openedApp: Boolean(parsed.openedApp),
      liked: Boolean(parsed.liked),
      uploadedGarment: Boolean(parsed.uploadedGarment),
      createdOutfit: Boolean(parsed.createdOutfit),
      addedToCalendar: Boolean(parsed.addedToCalendar),
    };
  } catch {
    return createEmptySnapshot(today);
  }
}

export function hasAnyEngagementToday(snapshot = getTodayActivitySnapshot()): boolean {
  return (
    snapshot.openedApp ||
    snapshot.liked ||
    snapshot.uploadedGarment ||
    snapshot.createdOutfit ||
    snapshot.addedToCalendar
  );
}

/**
 * Records a user action for today and automatically re-syncs native local notifications
 * so redundant reminders ("sube prenda", "crea outfit", etc.) are cancelled immediately for today.
 */
export function recordDailyActivity(
  activity: DailyActivityType,
  options?: { isPro?: boolean; skipResync?: boolean }
): DailyActivitySnapshot {
  const current = getTodayActivitySnapshot();
  const changed = !current[activity];
  const next: DailyActivitySnapshot = {
    ...current,
    [activity]: true,
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}

    if (changed && !options?.skipResync) {
      import('./nativeSchedule')
        .then(({ resyncSmartNotifications }) =>
          resyncSmartNotifications({ isPro: options?.isPro })
        )
        .catch(() => {});
    }
  }

  return next;
}
