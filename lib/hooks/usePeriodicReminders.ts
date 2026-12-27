'use client';

import { useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { useUser } from '@/store/userStore';
import { useRealtimeStore } from '@/store/realtimeStore';
import { useNotificationSettingsStore } from '@/store/notificationSettingsStore';
import { useLanguageStore } from '@/store/languageStore';
import { sendSystemNotification } from '@/lib/notifications/desktopNotification';
import { getScheduledRemindersForLanguage, type SupportedNotificationLang } from '@/lib/notifications/notificationCopy';
import { getDeviceGpsCoords } from '@/lib/location/locationSettings';
import { hasAnyEngagementToday } from '@/lib/notifications/dailyActivityTracker';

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

    // If not cached, silently read native/cached coordinates without ever prompting the user
    if (!coords) {
      try {
        const res = await getDeviceGpsCoords({ requestPermission: false });
        if (res.ok && typeof res.lat === 'number' && typeof res.lon === 'number') {
          coords = { lat: res.lat, lon: res.lon };
        }
      } catch {
        // Ignore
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

async function buildContextualDailyReminder(
  hour: number,
  lang: SupportedNotificationLang
): Promise<{
  title: string;
  message: string;
  targetUrl: string;
}> {
  const now = new Date();
  const reminders = getScheduledRemindersForLanguage(lang);
  const byId = (id: number) => reminders.find((r) => r.id === id) || reminders[0];

  if (now.getDay() === 0 && hour >= 19) {
    const r = byId(1006);
    return { title: r.title, message: r.body, targetUrl: r.url };
  }

  if (now.getDay() === 5 && hour >= 19) {
    const r = byId(1005);
    return { title: r.title, message: r.body, targetUrl: r.url };
  }

  if (hour === 14) {
    const r = byId(1002);
    return { title: r.title, message: r.body, targetUrl: r.url };
  }

  if (hour >= 19) {
    const r = byId(1003);
    return { title: r.title, message: r.body, targetUrl: r.url };
  }

  const morning = byId(1001);
  return { title: morning.title, message: morning.body, targetUrl: morning.url };
}

export function usePeriodicReminders() {
  const { user } = useUser();
  const addNotification = useRealtimeStore((state) => state.addNotification);
  const { settings } = useNotificationSettingsStore();
  const language = useLanguageStore((state) => state.language);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const triggerScheduledReminder = async (hour: number, todayKey: string, storageKey: string) => {
    if (!user) return;
    if (!settings.reminders) return;

    // Mark as sent for today immediately to prevent duplicate triggers
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, todayKey);
    }

    const item = await buildContextualDailyReminder(hour, language);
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
    // On native iOS/Android, UNUserNotificationCenter (nativeSchedule.ts) owns all scheduled reminders.
    // Running web periodic reminders on native caused duplicate notifications!
    if (Capacitor.isNativePlatform()) return;

    const storageKey = `${DAILY_STORAGE_KEY_PREFIX}${user.id}`;

    const checkSchedule = () => {
      if (typeof window === 'undefined') return;
      // If user already engaged today (opened app, liked, uploaded garment, created outfit, or added to calendar),
      // do not spam redundant "upload garment / create outfit" nudges.
      if (hasAnyEngagementToday()) return;

      const now = new Date();
      const currentHour = now.getHours();
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;

      const lastSentDate = localStorage.getItem(storageKey);
      if (lastSentDate === todayKey) {
        return; // Already sent today's scheduled notification
      }

      // Trigger if user is in one of the scheduled windows: 08:00, 14:00, or 20:00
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
