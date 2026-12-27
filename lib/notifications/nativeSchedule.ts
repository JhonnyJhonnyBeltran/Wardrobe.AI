import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  getClientActiveLanguage,
  getScheduledRemindersForLanguage,
  getStreakNotificationCopy,
  resolveNotificationLanguage,
} from './notificationCopy';
import {
  getTodayActivitySnapshot,
  hasAnyEngagementToday,
} from './dailyActivityTracker';

const STREAK_STATE_CACHE_KEY = 'klozet_notif_streak_state_v1';
const TRIP_STATE_CACHE_KEY = 'klozet_notif_trip_state_v1';
const PRO_STATE_CACHE_KEY = 'klozet_notif_is_pro_v1';

// Legacy recurring IDs (1001..1006), streak IDs (2001..2006), trip IDs (3001..3002),
// plus new date-based smart IDs (4000..4040) so we always clean up cleanly with zero duplicates.
const ALL_MANAGED_IDS = [
  1001, 1002, 1003, 1004, 1005, 1006,
  2001, 2002, 2003, 2004, 2005, 2006,
  3001, 3002,
  ...Array.from({ length: 40 }, (_, i) => 4000 + i),
];

// Hard daily caps requested:
// - Normal day (no streak at risk): max 2 local reminders
// - Peak day (streak at risk or 1-day grace recovery): absolute hard cap of 4 local reminders
const MAX_DAILY_NORMAL = 2;
const MAX_DAILY_STREAK_PEAK = 4;
const HORIZON_DAYS = 4; // Schedule exact dates for today (0) + next 3 days (1..3)

export interface StreakNotificationState {
  streak: number;
  activeToday: boolean;
  canRecover: boolean;
  recoverableStreak: number;
}

export interface TripNotificationInput {
  id: string;
  destination: string;
  startDate: string;
  endDate: string;
  missingDays: number;
}

interface CandidateNotification {
  dayOffset: number;
  at: Date;
  priority: number; // Higher = more important (kept first when enforcing daily cap)
  title: string;
  body: string;
  url: string;
}

function buildLocalDateAt(dayOffset: number, hour: number, minute: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function readCachedStreakState(): StreakNotificationState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STREAK_STATE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as StreakNotificationState) : null;
  } catch {
    return null;
  }
}

function readCachedTrips(): TripNotificationInput[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(TRIP_STATE_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readCachedIsPro(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(PRO_STATE_CACHE_KEY) === '1';
  } catch {
    return false;
  }
}

let syncInFlight: Promise<void> | null = null;
let pendingResync = false;

/**
 * Unified Smart Notification Scheduler (iOS / Android):
 * - Cancels ALL redundant engagement reminders ("sube prenda", "qué look toca", "crea outfit", etc.)
 *   for TODAY if the user has already opened the app, liked, uploaded a garment, created an outfit,
 *   or added an outfit to the calendar today.
 * - Never sends Pro upsell reminders to users who are already Pro.
 * - Enforces a strict daily budget:
 *     * Normal day: max 2 local notifications
 *     * Peak day (active streak at risk or 1-day recovery): absolute hard cap of 4 notifications
 * - Schedules exact dates for today + next 3 days (no blind `repeats: true` spam).
 */
export async function resyncSmartNotifications(options?: {
  explicitLang?: string | null;
  isPro?: boolean;
  requestPermission?: boolean;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!Capacitor.isNativePlatform()) return;

  if (typeof options?.isPro === 'boolean') {
    try {
      localStorage.setItem(PRO_STATE_CACHE_KEY, options.isPro ? '1' : '0');
    } catch {}
  }

  if (syncInFlight) {
    pendingResync = true;
    return syncInFlight;
  }

  syncInFlight = (async () => {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display !== 'granted') {
        if (!options?.requestPermission) return;
        const req = await LocalNotifications.requestPermissions();
        if (req.display !== 'granted') return;
      }

      const activeLang = options?.explicitLang
        ? resolveNotificationLanguage(options.explicitLang)
        : getClientActiveLanguage();

      const activity = getTodayActivitySnapshot();
      const engagedToday = hasAnyEngagementToday(activity);
      const streakState = readCachedStreakState();
      const trips = readCachedTrips();
      const isPro = typeof options?.isPro === 'boolean' ? options.isPro : readCachedIsPro();

      const reminders = getScheduledRemindersForLanguage(activeLang);
      const byId = (id: number) => reminders.find((r) => r.id === id) || reminders[0];

      const now = Date.now();
      const candidates: CandidateNotification[] = [];

      const addCandidate = (
        dayOffset: number,
        hour: number,
        minute: number,
        priority: number,
        title: string,
        body: string,
        url: string
      ) => {
        const at = buildLocalDateAt(dayOffset, hour, minute);
        if (at.getTime() > now + 60_000) {
          candidates.push({ dayOffset, at, priority, title, body, url });
        }
      };

      const activeToday = Boolean(streakState?.activeToday || activity.addedToCalendar);
      const streak = streakState?.streak ?? 0;
      const canRecover = Boolean(streakState?.canRecover && !activeToday);
      const recoverableStreak = streakState?.recoverableStreak ?? 0;

      // Track which dayOffsets are "streak peak" days (allowed up to 4 max; normal days capped at 2)
      const streakPeakDays = new Set<number>();

      // 1. Streak protection / 1-day recovery notifications (highest priority)
      if (activeToday && streak > 0) {
        const copy = getStreakNotificationCopy(activeLang, streak);
        // Tomorrow (day 1): 2 protection alerts (18:30, 21:45) + 1 last call if streak >= 3 (22:45)
        streakPeakDays.add(1);
        addCandidate(1, 18, 30, 95, copy.protectAfternoon.title, copy.protectAfternoon.body, '/closet?tab=calendar&day=today');
        addCandidate(1, 21, 45, 98, copy.protectEvening.title, copy.protectEvening.body, '/closet?tab=calendar&day=today');
        if (streak >= 3) {
          addCandidate(1, 22, 45, 90, copy.protectLastCall.title, copy.protectLastCall.body, '/closet?tab=calendar&day=today');
        }
        // Day after (day 2): 2 recovery grace alerts (11:00, 20:00)
        streakPeakDays.add(2);
        addCandidate(2, 11, 0, 92, copy.recoverMorning.title, copy.recoverMorning.body, '/closet?tab=calendar&day=today');
        addCandidate(2, 20, 0, 96, copy.recoverLastCall.title, copy.recoverLastCall.body, '/closet?tab=calendar&day=today');
      } else if (!activeToday && !canRecover && streak > 0) {
        const copy = getStreakNotificationCopy(activeLang, streak);
        // Today (day 0): streak at risk! Max 2 alerts if user already engaged today, up to 3 if inactive
        streakPeakDays.add(0);
        addCandidate(0, 18, 30, 95, copy.protectAfternoon.title, copy.protectAfternoon.body, '/closet?tab=calendar&day=today');
        addCandidate(0, 21, 45, 98, copy.protectEvening.title, copy.protectEvening.body, '/closet?tab=calendar&day=today');
        if (!engagedToday && streak >= 3) {
          addCandidate(0, 22, 45, 90, copy.protectLastCall.title, copy.protectLastCall.body, '/closet?tab=calendar&day=today');
        }
        // Tomorrow (day 1): 1-day recovery grace window
        streakPeakDays.add(1);
        addCandidate(1, 11, 0, 92, copy.recoverMorning.title, copy.recoverMorning.body, '/closet?tab=calendar&day=today');
        addCandidate(1, 20, 0, 96, copy.recoverLastCall.title, copy.recoverLastCall.body, '/closet?tab=calendar&day=today');
      } else if (canRecover && recoverableStreak > 0) {
        const copy = getStreakNotificationCopy(activeLang, recoverableStreak);
        // Today IS the 24h recovery window
        streakPeakDays.add(0);
        addCandidate(0, 11, 0, 92, copy.recoverMorning.title, copy.recoverMorning.body, '/closet?tab=calendar&day=today');
        addCandidate(0, 17, 0, 94, copy.recoverAfternoon.title, copy.recoverAfternoon.body, '/closet?tab=calendar&day=today');
        addCandidate(0, 21, 0, 98, copy.recoverLastCall.title, copy.recoverLastCall.body, '/closet?tab=calendar&day=today');
      }

      // 2. Trip planning reminder (only if upcoming trip has missing days; max 1/day)
      const targetTrip = trips.find((t) => t.missingDays > 0);
      if (targetTrip) {
        const tripTitle = `Tu viaje a ${targetTrip.destination}`;
        const tripBody =
          targetTrip.missingDays === 1
            ? `Te falta 1 día por planificar de tu viaje a ${targetTrip.destination}.`
            : `Te faltan ${targetTrip.missingDays} días por planificar de tu viaje a ${targetTrip.destination}.`;
        addCandidate(0, 18, 0, 80, tripTitle, tripBody, '/closet?tab=calendar');
        addCandidate(1, 11, 30, 75, tripTitle, tripBody, '/closet?tab=calendar');
      }

      // 3. Soft engagement reminders — STRICTLY SKIPPED FOR TODAY if user already engaged today!
      for (let dayOffset = 0; dayOffset < HORIZON_DAYS; dayOffset++) {
        if (dayOffset === 0 && engagedToday) {
          // User already opened app / liked / uploaded garment / created outfit / added to calendar today:
          // DO NOT send "sube prenda", "qué look toca", "crea outfit", or weekly nudges today!
          continue;
        }

        const dateObj = buildLocalDateAt(dayOffset, 12, 0);
        const jsWeekday = dateObj.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat

        // Morning look check (09:00)
        const rMorning = byId(1001);
        addCandidate(dayOffset, 9, 0, 50, rMorning.title, rMorning.body, rMorning.url);

        // Pick at most ONE afternoon/evening contextual reminder per day (never both!)
        if (jsWeekday === 0) {
          const rSun = byId(1006);
          addCandidate(dayOffset, 20, 0, 45, rSun.title, rSun.body, rSun.url);
        } else if (jsWeekday === 1) {
          const rMon = byId(1003);
          addCandidate(dayOffset, 20, 0, 45, rMon.title, rMon.body, rMon.url);
        } else if (jsWeekday === 3) {
          const rWed = byId(1004);
          addCandidate(dayOffset, 20, 0, 45, rWed.title, rWed.body, rWed.url);
        } else if (jsWeekday === 5 && !isPro) {
          const rFri = byId(1005);
          addCandidate(dayOffset, 19, 30, 40, rFri.title, rFri.body, rFri.url);
        } else {
          // Tue / Thu / Sat (or Fri for Pro users): light garment upload nudge at 14:30
          const rUpload = byId(1002);
          addCandidate(dayOffset, 14, 30, 35, rUpload.title, rUpload.body, rUpload.url);
        }
      }

      // 4. Enforce STRICT daily budget per dayOffset (<= 2 normal, <= 4 peak streak day)
      //    and minimum 90-minute spacing between notifications on the same day.
      const finalToSchedule: Array<{
        id: number;
        title: string;
        body: string;
        schedule: { at: Date; allowWhileIdle: boolean };
        extra: { url: string };
        sound: string;
      }> = [];

      let nextId = 4000;
      for (let dayOffset = 0; dayOffset < HORIZON_DAYS; dayOffset++) {
        const isPeak = streakPeakDays.has(dayOffset);
        // If user already engaged today, even on streak peak day cap at 2 (streak protection only)
        const cap =
          dayOffset === 0 && engagedToday
            ? isPeak
              ? 2
              : 1 // Only trip reminder if any
            : isPeak
            ? MAX_DAILY_STREAK_PEAK
            : MAX_DAILY_NORMAL;

        const dayCandidates = candidates
          .filter((c) => c.dayOffset === dayOffset)
          .sort((a, b) => b.priority - a.priority);

        const chosen: CandidateNotification[] = [];
        for (const c of dayCandidates) {
          if (chosen.length >= cap) break;
          // Enforce >= 75 min spacing between two local notifications on the same day
          const tooClose = chosen.some(
            (existing) => Math.abs(existing.at.getTime() - c.at.getTime()) < 75 * 60_000
          );
          if (tooClose) continue;
          chosen.push(c);
        }

        chosen.sort((a, b) => a.at.getTime() - b.at.getTime());
        for (const c of chosen) {
          if (nextId >= 4040) break;
          finalToSchedule.push({
            id: nextId++,
            title: c.title,
            body: c.body,
            schedule: { at: c.at, allowWhileIdle: true },
            extra: { url: c.url },
            sound: 'default',
          });
        }
      }

      // Cancel all old & managed IDs first so no stale repeating notification ever fires
      await LocalNotifications.cancel({
        notifications: ALL_MANAGED_IDS.map((id) => ({ id })),
      }).catch(() => {});

      if (finalToSchedule.length > 0) {
        await LocalNotifications.schedule({ notifications: finalToSchedule });
      }
    } catch (err) {
      console.warn('[NativeSchedule] Smart notification sync failed:', err);
    } finally {
      syncInFlight = null;
      if (pendingResync) {
        pendingResync = false;
        void resyncSmartNotifications();
      }
    }
  })();

  return syncInFlight;
}

/**
 * Initializes native local notifications with smart activity-aware scheduling.
 */
export async function setupNativeBackgroundReminders(
  _force = false,
  explicitLang?: string | null,
  isPro?: boolean
): Promise<void> {
  await resyncSmartNotifications({
    explicitLang,
    isPro,
    requestPermission: true,
  });
}

/**
 * Updates cached streak state and immediately resyncs the unified smart schedule.
 */
export async function scheduleStreakProtectionNotifications(
  state: StreakNotificationState,
  explicitLang?: string | null
): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STREAK_STATE_CACHE_KEY, JSON.stringify(state));
  } catch {}
  await resyncSmartNotifications({ explicitLang });
}

/**
 * Updates cached trip planning state and immediately resyncs the unified smart schedule.
 */
export async function scheduleTripPlanningNotifications(
  tripsWithMissing: TripNotificationInput[]
): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TRIP_STATE_CACHE_KEY, JSON.stringify(tripsWithMissing));
  } catch {}
  await resyncSmartNotifications();
}
