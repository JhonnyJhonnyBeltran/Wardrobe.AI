import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  getClientActiveLanguage,
  getScheduledRemindersForLanguage,
  resolveNotificationLanguage,
} from './notificationCopy';

const SCHEDULED_LANG_KEY = 'klozet_native_reminders_lang_v5';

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
