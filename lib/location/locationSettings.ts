'use client';

import { Capacitor } from '@capacitor/core';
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

export async function getDeviceGpsCoords(options?: {
  requestPermission?: boolean;
}): Promise<{ ok: boolean; lat?: number; lon?: number; status?: string }> {
  const requestPermission = Boolean(options?.requestPermission);

  if (typeof window === 'undefined') {
    return { ok: false, status: 'ssr' };
  }

  // 1. Native iOS: always use CoreLocation via KlozetWidgetBridge (never WKWebView navigator.geolocation)
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios') {
    const bridge = (window as any).Capacitor?.Plugins?.KlozetWidgetBridge;
    if (bridge?.getNativeLocation) {
      try {
        const res = await bridge.getNativeLocation({ requestPermission });
        if (res?.ok && typeof res.lat === 'number' && typeof res.lon === 'number') {
          try {
            localStorage.setItem(
              'klozet_weather_coords_cache',
              JSON.stringify({ lat: res.lat, lon: res.lon })
            );
          } catch {}
          return { ok: true, lat: res.lat, lon: res.lon, status: 'granted' };
        }
        return { ok: false, status: res?.status || 'denied' };
      } catch {
        return { ok: false, status: 'error' };
      }
    }
    return { ok: false, status: 'unavailable' };
  }

  // 2. Web: if passive (not interactive), only read if cached or permission is already granted
  if (!requestPermission) {
    try {
      const cachedRaw = localStorage.getItem('klozet_weather_coords_cache');
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (typeof parsed?.lat === 'number' && typeof parsed?.lon === 'number') {
          return { ok: true, lat: parsed.lat, lon: parsed.lon, status: 'cached' };
        }
      }
      if ('permissions' in navigator) {
        const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        if (perm.state !== 'granted') {
          return { ok: false, status: perm.state };
        }
      } else {
        return { ok: false, status: 'not_requested' };
      }
    } catch {
      return { ok: false, status: 'not_requested' };
    }
  }

  // 3. Web interactive or already-granted fetch
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ok: false, status: 'unavailable' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        try {
          localStorage.setItem('klozet_weather_coords_cache', JSON.stringify(coords));
        } catch {}
        resolve({ ok: true, ...coords, status: 'granted' });
      },
      () => resolve({ ok: false, status: 'denied' }),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 10 * 60 * 1000 }
    );
  });
}

export function requestDeviceGpsPermission(): Promise<{ ok: boolean; lat?: number; lon?: number }> {
  return getDeviceGpsCoords({ requestPermission: true });
}
