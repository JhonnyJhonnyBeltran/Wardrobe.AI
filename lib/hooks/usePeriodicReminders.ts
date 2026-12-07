'use client';

import { useEffect, useRef } from 'react';
import { useUser } from '@/store/userStore';
import { useRealtimeStore } from '@/store/realtimeStore';
import { useNotificationSettingsStore } from '@/store/notificationSettingsStore';
import { sendSystemNotification } from '@/lib/notifications/desktopNotification';

const DAILY_STORAGE_KEY_PREFIX = 'klozet_daily_scheduled_reminder_';
const COORDS_CACHE_KEY = 'klozet_weather_coords_cache';
const TARGET_HOURS = [8, 14, 20]; // 08:00 (Mañana), 14:00 (Tarde), 20:00 (Noche/Domingo)

interface WeatherSnapshot {
  temperature: number;
  weatherCode: number;
  isSunny: boolean;
}

function getSeasonByMonth(monthZeroIndexed: number): 'winter' | 'spring' | 'summer' | 'autumn' {
  // Hemisferio norte por defecto (España / Europa)
  if (monthZeroIndexed === 11 || monthZeroIndexed === 0 || monthZeroIndexed === 1) return 'winter';
  if (monthZeroIndexed >= 2 && monthZeroIndexed <= 4) return 'spring';
  if (monthZeroIndexed >= 5 && monthZeroIndexed <= 8) return 'summer';
  return 'autumn';
}

async function fetchLocalWeatherIfAvailable(): Promise<WeatherSnapshot | null> {
  if (typeof window === 'undefined') return null;

  try {
    let coords: { lat: number; lon: number } | null = null;
    const cachedRaw = localStorage.getItem(COORDS_CACHE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      if (typeof parsed?.lat === 'number' && typeof parsed?.lon === 'number') {
        coords = parsed;
      }
    }

    // If not cached, check if geolocation permission is already granted without prompting intrusively
    if (!coords && 'permissions' in navigator && 'geolocation' in navigator) {
      try {
        const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        if (perm.state === 'granted') {
          coords = await new Promise<{ lat: number; lon: number } | null>((resolve) => {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
                localStorage.setItem(COORDS_CACHE_KEY, JSON.stringify(c));
                resolve(c);
              },
              () => resolve(null),
              { timeout: 3500, maximumAge: 6 * 60 * 60 * 1000 }
            );
          });
        }
      } catch {
        // Ignore permission query error
      }
    }

    if (!coords) return null;

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat.toFixed(3)}&longitude=${coords.lon.toFixed(3)}&current_weather=true`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const cw = data?.current_weather;
    if (!cw || typeof cw.temperature !== 'number') return null;

    const code = Number(cw.weathercode ?? 0);
    const isSunny = code === 0 || code === 1 || code === 2;
    return {
      temperature: cw.temperature,
      weatherCode: code,
      isSunny,
    };
  } catch {
    return null;
  }
}

async function buildContextualDailyReminder(hour: number): Promise<{
  title: string;
  message: string;
  targetUrl: string;
}> {
  const now = new Date();
  const weather = await fetchLocalWeatherIfAvailable();

  // 1. Weekend / Sunday evening Duolingo prompt (Premium + save hours)
  if (now.getDay() === 0 && hour >= 19) {
    return {
      title: '👀👀👀👀 Ahorra 3 horas esta semana',
      message: 'Añade tus outfits en el calendario en 2 minutos y obtén Klozet Pro más barato.',
      targetUrl: '/closet?tab=calendar',
    };
  }

  if (now.getDay() === 5 && hour >= 19) {
    return {
      title: '👀👀👀 Obtén el Premium más barato',
      message: 'Desbloquea Kloe Pro al mejor precio y ahorra horas cada semana eligiendo look.',
      targetUrl: '/premium',
    };
  }

  // 2. Afternoon wardrobe nudge (14:00)
  if (hour === 14) {
    return {
      title: '👀👀👀👀 ¡Regresa pronto a tu armario!',
      message: 'Ahorra 2 horas esta semana. Añade prendas ya o guarda tu outfit de hoy en 1 tap.',
      targetUrl: '/closet?action=new-item',
    };
  }

  // 3. Morning Duolingo-style weather-aware nudge (08:00)
  if (weather) {
    return {
      title: `👀👀👀 ${Math.round(weather.temperature)}°C · ¡Añade tu outfit de hoy!`,
      message: 'Kloe te está mirando... elige tu look en 10 segundos y ahorra 2 horas esta semana.',
      targetUrl: '/closet?tab=calendar',
    };
  }

  return {
    title: '👀👀👀 ¡Añade tu outfit de hoy!',
    message: 'Ahorra 2 horas esta semana frente al espejo. Kloe te espera en tu armario.',
    targetUrl: '/closet?tab=calendar',
  };
}

export function usePeriodicReminders() {
  const { user } = useUser();
  const addNotification = useRealtimeStore((state) => state.addNotification);
  const { settings } = useNotificationSettingsStore();
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const triggerScheduledReminder = async (hour: number, todayKey: string, storageKey: string) => {
    if (!user) return;
    if (!settings.reminders) return;

    // Mark as sent for today immediately to prevent duplicate triggers
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, todayKey);
    }

    const item = await buildContextualDailyReminder(hour);
    const notificationId = `reminder_${Date.now()}`;

    // 1. Add to In-App Realtime Notification Store
    addNotification({
      id: notificationId,
      sender_id: 'system',
      type: 'system',
      title: item.title,
      message: item.message,
      read: false,
      created_at: new Date().toISOString(),
      data: {
        targetUrl: item.targetUrl,
      },
      sender: {
        username: 'Klozet',
        avatar_url: '/klozet-logo-dark.png',
      },
    });

    // 2. Trigger Native Desktop/Mobile System Notification via sendSystemNotification
    if (settings.popupToasts) {
      sendSystemNotification({
        title: item.title,
        body: item.message,
        icon: '/klozet-logo-dark.png',
        badge: '/klozet-logo-dark.png',
        tag: 'klozet-daily-reminder',
        data: { url: item.targetUrl },
      });
    }
  };

  useEffect(() => {
    if (!user?.id) return;

    const storageKey = `${DAILY_STORAGE_KEY_PREFIX}${user.id}`;

    const checkSchedule = () => {
      if (typeof window === 'undefined') return;
      const now = new Date();
      const currentHour = now.getHours();
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;

      const lastSentDate = localStorage.getItem(storageKey);
      if (lastSentDate === todayKey) {
        return; // Already sent today's scheduled notification
      }

      // Trigger if user is in one of the scheduled windows: 08:00, 15:00, or 16:00
      if (TARGET_HOURS.includes(currentHour)) {
        triggerScheduledReminder(currentHour, todayKey, storageKey);
      }
    };

    // Check shortly after mount and then every 10 minutes to catch 08:00, 15:00, or 16:00 windows
    const initialTimeout = setTimeout(checkSchedule, 4000);
    timerRef.current = setInterval(checkSchedule, 10 * 60 * 1000);

    return () => {
      clearTimeout(initialTimeout);
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [user?.id, settings.reminders, settings.popupToasts]);
}
