'use client';

import { supabase } from '@/lib/supabase/client';

export interface GpsLocationSettings {
  /** Ubicación GPS automática del móvil (para clima actual y Kloe) */
  gpsEnabled: boolean;
  /** Clima automático en calendario y widget según tu ubicación */
  autoWeatherSync: boolean;
}

const STORAGE_KEY = 'klozet_gps_location_settings_v1';

export const DEFAULT_GPS_SETTINGS: GpsLocationSettings = {
  gpsEnabled: true,
  autoWeatherSync: true,
};

export function getGpsSettings(): GpsLocationSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_GPS_SETTINGS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GPS_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      gpsEnabled: typeof parsed.gpsEnabled === 'boolean' ? parsed.gpsEnabled : true,
      autoWeatherSync: typeof parsed.autoWeatherSync === 'boolean' ? parsed.autoWeatherSync : true,
    };
  } catch {
    return { ...DEFAULT_GPS_SETTINGS };
  }
}

export async function saveGpsSettings(
  next: GpsLocationSettings,
  userId?: string | null
): Promise<GpsLocationSettings> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }

  if (userId) {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('notification_preferences')
        .eq('id', userId)
        .maybeSingle();

      const existing = ((data as any)?.notification_preferences || {}) as Record<string, any>;
      await (supabase as any)
        .from('profiles')
        .update({
          notification_preferences: {
            ...existing,
            gps_location_settings: next,
          },
        })
        .eq('id', userId);
    } catch {
      // Non-blocking DB persistence
    }
  }

  return next;
}

export function requestDeviceGpsPermission(): Promise<{ ok: boolean; lat?: number; lon?: number }> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ok: false });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        try {
          localStorage.setItem('klozet_weather_coords_cache', JSON.stringify(coords));
        } catch {}
        resolve({ ok: true, ...coords });
      },
      () => resolve({ ok: false }),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60 * 1000 }
    );
  });
}
