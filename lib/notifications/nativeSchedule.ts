import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const SCHEDULED_FLAG_KEY = 'klozet_native_reminders_scheduled_v4_duolingo';

/**
 * Schedules recurring iOS system-level Duolingo-style notifications into UNUserNotificationCenter.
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

    // Cancel previous reminder IDs so updated Duolingo copy replaces old notifications cleanly
    await LocalNotifications.cancel({
      notifications: [
        { id: 1001 },
        { id: 1002 },
        { id: 1003 },
        { id: 1004 },
        { id: 1005 },
        { id: 1006 },
      ],
    }).catch(() => {});

    // Schedule Duolingo-style OS notifications into iOS Notification Center
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 1001,
          title: '👀👀👀 ¡Añade tu outfit de hoy!',
          body: 'Ahorra 2 horas esta semana frente al espejo. Kloe te está mirando... elige tu look ya.',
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
          title: '👀👀👀👀 Tu armario te está esperando...',
          body: '¡No rompas tu racha! Añade prendas ya o guarda tu outfit de hoy en 10 segundos.',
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
          title: '👀👀👀 Ahorra 3 horas esta semana',
          body: '¿Otra vez dudando qué ponerte mañana? Deja tu outfit listo en el calendario ahora.',
          schedule: {
            on: { weekday: 2, hour: 20, minute: 0 }, // Lunes 20:00
            repeats: true,
            allowWhileIdle: true,
          },
          extra: { url: '/closet?tab=calendar' },
          sound: 'default',
        },
        {
          id: 1004,
          title: '👀👀👀👀 ¡Regresa pronto a Klozet!',
          body: 'Kloe lleva todo el día esperándote. Añade tu outfit de hoy y sigue sumando estilo.',
          schedule: {
            on: { weekday: 4, hour: 20, minute: 0 }, // Miércoles 20:00
            repeats: true,
            allowWhileIdle: true,
          },
          extra: { url: '/closet?tab=calendar' },
          sound: 'default',
        },
        {
          id: 1005,
          title: '👀👀👀 Obtén el Premium más barato',
          body: 'Desbloquea Kloe Pro, ahorra horas cada semana y planifica tus looks al mejor precio.',
          schedule: {
            on: { weekday: 6, hour: 19, minute: 30 }, // Viernes 19:30
            repeats: true,
            allowWhileIdle: true,
          },
          extra: { url: '/premium' },
          sound: 'default',
        },
        {
          id: 1006,
          title: '👀👀👀👀 Ahorra 3 horas esta semana',
          body: 'Dedica 2 minutos hoy, añade tus outfits al calendario y obtén Klozet Pro más barato.',
          schedule: {
            on: { weekday: 1, hour: 20, minute: 0 }, // Domingo 20:00
            repeats: true,
            allowWhileIdle: true,
          },
          extra: { url: '/closet?tab=calendar' },
          sound: 'default',
        },
      ],
    });

    localStorage.setItem(SCHEDULED_FLAG_KEY, 'true');
    console.log('[NativeSchedule] Duolingo-style iOS background reminders scheduled.');
  } catch (err) {
    console.warn('[NativeSchedule] Failed to schedule native background reminders:', err);
  }
}
