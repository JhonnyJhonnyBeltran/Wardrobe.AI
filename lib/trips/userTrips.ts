'use client';

import { supabase } from '@/lib/supabase/client';

export interface UserTrip {
  id: string;
  destination: string;
  lat?: number;
  lon?: number;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  createdAt: string;
}

const STORAGE_KEY_PREFIX = 'klozet_user_trips_v1_';

export function getTripDates(trip: Pick<UserTrip, 'startDate' | 'endDate'>): string[] {
  const result: string[] = [];
  if (!trip.startDate || !trip.endDate) return result;
  const start = new Date(`${trip.startDate}T12:00:00`);
  const end = new Date(`${trip.endDate}T12:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return result;

  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 31) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    result.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }
  return result;
}

export function findTripForDate(trips: UserTrip[], dateStr: string): UserTrip | null {
  if (!dateStr || !Array.isArray(trips)) return null;
  return (
    trips.find(
      (t) =>
        t &&
        typeof t.startDate === 'string' &&
        typeof t.endDate === 'string' &&
        dateStr >= t.startDate &&
        dateStr <= t.endDate
    ) || null
  );
}

export function getCachedUserTrips(userId: string): UserTrip[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function loadUserTrips(userId: string): Promise<UserTrip[]> {
  if (!userId) return [];
  const cached = getCachedUserTrips(userId);
  try {
    const { data } = await (supabase as any)
      .from('profiles')
      .select('notification_preferences')
      .eq('id', userId)
      .maybeSingle();

    const prefs =
      data?.notification_preferences && typeof data.notification_preferences === 'object'
        ? data.notification_preferences
        : {};
    if (Array.isArray(prefs.user_trips)) {
      const trips: UserTrip[] = prefs.user_trips.filter(
        (t: any) => t && t.id && t.destination && t.startDate && t.endDate
      );
      try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(trips));
      } catch {}
      return trips;
    }
  } catch {
    // Offline fallback to cached trips
  }
  return cached;
}

export async function saveUserTrips(userId: string, trips: UserTrip[]): Promise<UserTrip[]> {
  if (!userId) return trips;
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(trips));
  } catch {}

  try {
    const { data } = await (supabase as any)
      .from('profiles')
      .select('notification_preferences')
      .eq('id', userId)
      .maybeSingle();

    const existing =
      data?.notification_preferences && typeof data.notification_preferences === 'object'
        ? data.notification_preferences
        : {};

    await (supabase as any)
      .from('profiles')
      .update({
        notification_preferences: {
          ...existing,
          user_trips: trips,
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
  } catch (err) {
    console.warn('[UserTrips] Remote save notice:', err);
  }

  return trips;
}
