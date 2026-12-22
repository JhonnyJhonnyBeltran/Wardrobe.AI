import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  getClientActiveLanguage,
  getScheduledRemindersForLanguage,
  getStreakNotificationCopy,
  resolveNotificationLanguage,
} from './notificationCopy';

const SCHEDULED_LANG_KEY = 'klozet_native_reminders_lang_v6';
const STREAK_NOTIF_IDS = [2001, 2002, 2003, 2004, 2005, 2006];
const TRIP_NOTIF_IDS = [3001, 3002];

/**
 * Schedules recurring iOS system-level notifications into UNUserNotificationCenter
 * localized to the active app language (es, en, fr, de, it, pt).
 * Automatically re-schedules whenever the user changes the app language.
 */
export async function setupNativeBackgroundReminders(
  force = false,
  explicitLang?: string | null
): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!Capacitor.isNativePlatform()) return;

  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return;
    }

    const activeLang = explicitLang
      ? resolveNotificationLanguage(explicitLang)
      : getClientActiveLanguage();

    if (!force && localStorage.getItem(SCHEDULED_LANG_KEY) === activeLang) {
      return;
    }

    const reminders = getScheduledRemindersForLanguage(activeLang);

    // Cancel previous reminder IDs before scheduling in the new language
    await LocalNotifications.cancel({
      notifications: reminders.map((r) => ({ id: r.id })),
    }).catch(() => {});

    await LocalNotifications.schedule({
      notifications: reminders.map((r) => ({
        id: r.id,
        title: r.title,
        body: r.body,
        schedule: {
          on: r.schedule.weekday
            ? {
                weekday: r.schedule.weekday,
                hour: r.schedule.hour,
                minute: r.schedule.minute,
              }
            : {
                hour: r.schedule.hour,
                minute: r.schedule.minute,
              },
          repeats: true,
          allowWhileIdle: true,
        },
        extra: { url: r.url },
        sound: 'default',
      })),
    });

    localStorage.setItem(SCHEDULED_LANG_KEY, activeLang);
    console.log(`[NativeSchedule] Scheduled ${reminders.length} iOS reminders in "${activeLang}".`);
  } catch (err) {
    console.warn('[NativeSchedule] Failed to schedule native background reminders:', err);
  }
}


export interface StreakNotificationState {
  streak: number;
  activeToday: boolean;
  canRecover: boolean;
  recoverableStreak: number;
}

function buildLocalDateAt(dayOffset: number, hour: number, minute: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/**
 * Dynamic streak protection & 1-day recovery notification flow (iOS / Android):
 * - When active today: cancels today's warnings and arms tomorrow's protection (18:30 & 21:45)
 *   + day-after 1-day recovery window (10:30 & 19:30).
 * - When pending today (streak > 0, not added yet): arms today's protection + tomorrow's recovery window.
 * - When lost by exactly 1 day (canRecover): arms today's instant recovery reminders (10:30 & 19:30).
 * Tapping any streak notification opens /closet?tab=calendar&day=today directly.
 */
export async function scheduleStreakProtectionNotifications(
  state: StreakNotificationState,
  explicitLang?: string | null
): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!Capacitor.isNativePlatform()) return;

  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display !== 'granted') return;

    // Always clear previous dynamic streak notifications first so we never duplicate
    await LocalNotifications.cancel({
      notifications: STREAK_NOTIF_IDS.map((id) => ({ id })),
    }).catch(() => {});

    const activeLang = explicitLang
      ? resolveNotificationLanguage(explicitLang)
      : getClientActiveLanguage();

    const now = Date.now();
    const toSchedule: Array<{
      id: number;
      title: string;
      body: string;
      schedule: { at: Date; allowWhileIdle: boolean };
      extra: { url: string };
      sound: string;
    }> = [];

    const pushIfFuture = (id: number, at: Date, title: string, body: string) => {
      if (at.getTime() > now + 60_000) {
        toSchedule.push({
          id,
          title,
          body,
          schedule: { at, allowWhileIdle: true },
          extra: { url: '/closet?tab=calendar&day=today' },
          sound: 'default',
        });
      }
    };

    if (state.activeToday && state.streak > 0) {
      const copy = getStreakNotificationCopy(activeLang, state.streak);
      // Tomorrow: 3 emotional protection alerts (17:30, 20:30, 22:30)
      pushIfFuture(2001, buildLocalDateAt(1, 17, 30), copy.protectAfternoon.title, copy.protectAfternoon.body);
      pushIfFuture(2002, buildLocalDateAt(1, 20, 30), copy.protectEvening.title, copy.protectEvening.body);
      pushIfFuture(2003, buildLocalDateAt(1, 22, 30), copy.protectLastCall.title, copy.protectLastCall.body);
      // Day-after: 24h extra grace window revival alerts (10:00, 16:00, 21:00)
      pushIfFuture(2004, buildLocalDateAt(2, 10, 0), copy.recoverMorning.title, copy.recoverMorning.body);
      pushIfFuture(2005, buildLocalDateAt(2, 16, 0), copy.recoverAfternoon.title, copy.recoverAfternoon.body);
      pushIfFuture(2006, buildLocalDateAt(2, 21, 0), copy.recoverLastCall.title, copy.recoverLastCall.body);
    } else if (!state.activeToday && !state.canRecover && state.streak > 0) {
      const copy = getStreakNotificationCopy(activeLang, state.streak);
      // Today: emotional protection alerts
      pushIfFuture(2001, buildLocalDateAt(0, 17, 30), copy.protectAfternoon.title, copy.protectAfternoon.body);
      pushIfFuture(2002, buildLocalDateAt(0, 20, 30), copy.protectEvening.title, copy.protectEvening.body);
      pushIfFuture(2003, buildLocalDateAt(0, 22, 30), copy.protectLastCall.title, copy.protectLastCall.body);
      // Tomorrow: 24h extra grace window revival alerts
      pushIfFuture(2004, buildLocalDateAt(1, 10, 0), copy.recoverMorning.title, copy.recoverMorning.body);
      pushIfFuture(2005, buildLocalDateAt(1, 16, 0), copy.recoverAfternoon.title, copy.recoverAfternoon.body);
      pushIfFuture(2006, buildLocalDateAt(1, 21, 0), copy.recoverLastCall.title, copy.recoverLastCall.body);
    } else if (state.canRecover && state.recoverableStreak > 0) {
      const copy = getStreakNotificationCopy(activeLang, state.recoverableStreak);
      // Today IS the 24h extra grace window: 3 emotional revival alerts
      pushIfFuture(2004, buildLocalDateAt(0, 10, 0), copy.recoverMorning.title, copy.recoverMorning.body);
      pushIfFuture(2005, buildLocalDateAt(0, 16, 0), copy.recoverAfternoon.title, copy.recoverAfternoon.body);
      pushIfFuture(2006, buildLocalDateAt(0, 21, 0), copy.recoverLastCall.title, copy.recoverLastCall.body);
    }

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: toSchedule });
    }
  } catch (err) {
    console.warn('[NativeSchedule] Failed to schedule streak notifications:', err);
  }
}

export interface TripNotificationInput {
  id: string;
  destination: string;
  startDate: string;
  endDate: string;
  missingDays: number;
}

/**
 * Schedules a reminder if the user has an upcoming/active trip with unplanned outfit days.
 */
export async function scheduleTripPlanningNotifications(
  tripsWithMissing: TripNotificationInput[]
): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!Capacitor.isNativePlatform()) return;

  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display !== 'granted') return;

    await LocalNotifications.cancel({
      notifications: TRIP_NOTIF_IDS.map((id) => ({ id })),
    }).catch(() => {});

    const target = tripsWithMissing.find((t) => t.missingDays > 0);
    if (!target) return;

    const now = Date.now();
    const title = `Tu viaje a ${target.destination}`;
    const body =
      target.missingDays === 1
        ? `Te falta 1 día por planificar de tu viaje a ${target.destination}.`
        : `Te faltan ${target.missingDays} días por planificar de tu viaje a ${target.destination}.`;

    const candidates = [
      { id: 3001, at: buildLocalDateAt(0, 18, 0) },
      { id: 3002, at: buildLocalDateAt(1, 11, 0) },
    ].filter((c) => c.at.getTime() > now + 60_000);

    if (candidates.length > 0) {
      await LocalNotifications.schedule({
        notifications: candidates.map((c) => ({
          id: c.id,
          title,
          body,
          schedule: { at: c.at, allowWhileIdle: true },
          extra: { url: '/closet?tab=calendar' },
          sound: 'default',
        })),
      });
    }
  } catch (err) {
    console.warn('[NativeSchedule] Failed to schedule trip notifications:', err);
  }
}
