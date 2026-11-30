import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const SCHEDULED_FLAG_KEY = 'klozet_native_reminders_scheduled_v2';

/**
 * Schedules recurring iOS system-level notifications into UNUserNotificationCenter.
 * These notifications fire autonomously at the operating system level EVEN IF
 * the Klozet app is completely closed, suspended, or terminated.
 */
export async function setupNativeBackgroundReminders(force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!Capacitor.isNativePlatform()) return;

  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return;
    }

    if (!force && localStorage.getItem(SCHEDULED_FLAG_KEY) === 'true') {
      return;
    }

    // Cancel existing reminder IDs to prevent duplicates
    await LocalNotifications.cancel({
      notifications: [{ id: 1001 }, { id: 1002 }, { id: 1003 }],
    }).catch(() => {});

    // Schedule native OS notifications into iOS Notification Center
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 1001,
          title: '¿Qué te pones hoy?',
          body: 'Descubre tu combinación ideal con Kloe y el clima de tu ciudad.',
          schedule: {
            on: { hour: 8, minute: 30 },
            repeats: true,
            allowWhileIdle: true,
          },
          extra: { url: '/closet?tab=calendar' },
          sound: 'default',
        },
        {
          id: 1002,
          title: 'Tu look de hoy en Klozet',
          body: 'Revisa tu outfit y añade las prendas que estrenes.',
          schedule: {
            on: { hour: 14, minute: 30 },
            repeats: true,
            allowWhileIdle: true,
          },
          extra: { url: '/closet' },
          sound: 'default',
        },
        {
          id: 1003,
          title: 'Semana resuelta con Kloe',
          body: 'Dedica 2 minutos a tu calendario y sal cada mañana sin dudar.',
          schedule: {
            on: { weekday: 1, hour: 20, minute: 0 }, // Cada domingo a las 20:00
            repeats: true,
            allowWhileIdle: true,
          },
          extra: { url: '/closet?tab=calendar' },
          sound: 'default',
        },
      ],
    });

    localStorage.setItem(SCHEDULED_FLAG_KEY, 'true');
    console.log('[NativeSchedule] Native iOS background reminders scheduled.');
  } catch (err) {
    console.warn('[NativeSchedule] Failed to schedule native background reminders:', err);
  }
}
