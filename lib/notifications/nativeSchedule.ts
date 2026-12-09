import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  getClientActiveLanguage,
  getScheduledRemindersForLanguage,
  getStreakNotificationCopy,
  resolveNotificationLanguage,
} from './notificationCopy';

const SCHEDULED_LANG_KEY = 'klozet_native_reminders_lang_v5';
const STREAK_NOTIF_IDS = [2001, 2002, 2003, 2004];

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
      // Tomorrow protection (if user forgets to add tomorrow's outfit)
      pushIfFuture(2001, buildLocalDateAt(1, 18, 30), copy.protectEvening.title, copy.protectEvening.body);
      pushIfFuture(2002, buildLocalDateAt(1, 21, 45), copy.protectUrgent.title, copy.protectUrgent.body);
      // Day-after 1-day recovery window (if user misses tomorrow completely)
      pushIfFuture(2003, buildLocalDateAt(2, 10, 30), copy.recoverMorning.title, copy.recoverMorning.body);
      pushIfFuture(2004, buildLocalDateAt(2, 19, 30), copy.recoverEvening.title, copy.recoverEvening.body);
    } else if (!state.activeToday && state.streak > 0) {
      const copy = getStreakNotificationCopy(activeLang, state.streak);
      // Today protection
      pushIfFuture(2001, buildLocalDateAt(0, 18, 30), copy.protectEvening.title, copy.protectEvening.body);
      pushIfFuture(2002, buildLocalDateAt(0, 21, 45), copy.protectUrgent.title, copy.protectUrgent.body);
      // Tomorrow 1-day recovery window
      pushIfFuture(2003, buildLocalDateAt(1, 10, 30), copy.recoverMorning.title, copy.recoverMorning.body);
      pushIfFuture(2004, buildLocalDateAt(1, 19, 30), copy.recoverEvening.title, copy.recoverEvening.body);
    } else if (state.canRecover && state.recoverableStreak > 0) {
      const copy = getStreakNotificationCopy(activeLang, state.recoverableStreak);
      // Today 1-day recovery window
      pushIfFuture(2003, buildLocalDateAt(0, 10, 30), copy.recoverMorning.title, copy.recoverMorning.body);
      pushIfFuture(2004, buildLocalDateAt(0, 19, 30), copy.recoverEvening.title, copy.recoverEvening.body);
    }

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: toSchedule });
    }
  } catch (err) {
    console.warn('[NativeSchedule] Failed to schedule streak notifications:', err);
  }
}
