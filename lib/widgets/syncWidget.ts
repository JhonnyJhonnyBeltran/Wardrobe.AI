import { Capacitor } from '@capacitor/core';

export interface WidgetSnapshotSyncOptions {
  userId?: string | null;
  hasOutfit?: boolean;
  outfitId?: string | null;
  outfitName?: string | null;
  outfitImageUrl?: string | null;
  outfitItems?: Array<{
    name?: string | null;
    category?: string | null;
    image_url?: string | null;
    imageUrl?: string | null;
    position_x?: number | null;
    position_y?: number | null;
    scale?: number | null;
    rotation?: number | null;
    layer_order?: number | null;
  }> | null;
  city?: string | null;
  lat?: number | null;
  lon?: number | null;
  tempC?: number | null;
  condition?: string | null;
  isDay?: boolean | null;
  streak?: number | null;
  streakActiveToday?: boolean | null;
  streakLost?: boolean | null;
  daysSinceLastOutfit?: number | null;
  date?: string | null;
}

export function resolveToAbsoluteUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.trim() === '') return null;
  const trimmed = rawUrl.trim();
  if (trimmed === '/placeholder.png' || trimmed === 'placeholder.png') return null;

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://zitsnkacbmkeqnkjasbr.supabase.co';
  const cleanSupabaseUrl = supabaseUrl.replace(/\/+$/, '');

  if (
    trimmed.startsWith('clothing/') ||
    trimmed.startsWith('outfits/') ||
    trimmed.startsWith('posts/') ||
    trimmed.startsWith('avatars/') ||
    trimmed.startsWith('user_avatars/')
  ) {
    return `${cleanSupabaseUrl}/storage/v1/object/public/${trimmed}`;
  }

  return `https://klozet.es${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

/**
 * Syncs the authenticated user ID and today's outfit snapshot,
 * updating the native iOS WidgetKit App Group (es.klozet.app.KlozetWidgets)
 * and triggering an immediate timeline reload.
 */
export async function syncNativeWidget(params?: string | WidgetSnapshotSyncOptions | null) {
  if (typeof window === 'undefined') return;

  try {
    const opts: WidgetSnapshotSyncOptions =
      typeof params === 'string'
        ? { userId: params }
        : params || {};

    const effectiveUserId = opts.userId || (window as any)?.__klozet_user_id;
    const resolvedImageUrl = resolveToAbsoluteUrl(opts.outfitImageUrl) || '';

    // 1. Update server-side widget snapshot FIRST so when WidgetKit triggers reloadAllTimelines()
    // and queries GET /api/widgets/today, it ALWAYS receives the fresh hasOutfit / streak state immediately.
    const bodyPayload = {
      userId: effectiveUserId,
      ...opts,
      outfitImageUrl: resolvedImageUrl,
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      await fetch('/api/widgets/today', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(bodyPayload),
        cache: 'no-store',
        signal: controller.signal,
      }).catch(() => null);
      clearTimeout(timeout);
    } catch {
      // Non-blocking fallback
    }

    // 2. Now update App Group snapshot and trigger WidgetCenter.shared.reloadAllTimelines() on iOS
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios') {
      const bridge = (window as any).Capacitor?.Plugins?.KlozetWidgetBridge;
      if (bridge) {
        if (effectiveUserId) {
          bridge.syncUser({ userId: effectiveUserId }).catch(() => null);
        }

        if (
          opts.hasOutfit !== undefined ||
          opts.outfitName ||
          opts.city ||
          typeof opts.lat === 'number' ||
          typeof opts.streak === 'number' ||
          typeof opts.streakLost === 'boolean' ||
          typeof opts.daysSinceLastOutfit === 'number'
        ) {
          bridge.updateWidgetSnapshot({
            userId: effectiveUserId || '',
            ...(opts.hasOutfit !== undefined ? { hasOutfit: opts.hasOutfit } : {}),
            ...(opts.outfitName !== undefined ? { outfitName: opts.outfitName || '' } : {}),
            ...(opts.outfitImageUrl !== undefined ? { outfitImageUrl: resolvedImageUrl } : {}),
            ...(opts.city ? { city: opts.city } : {}),
            ...(typeof opts.lat === 'number' ? { lat: opts.lat } : {}),
            ...(typeof opts.lon === 'number' ? { lon: opts.lon } : {}),
            ...(typeof opts.tempC === 'number' ? { tempC: opts.tempC } : {}),
            ...(opts.condition ? { condition: opts.condition } : {}),
            ...(typeof opts.isDay === 'boolean' ? { isDay: opts.isDay } : {}),
            ...(typeof opts.streak === 'number' ? { streak: opts.streak } : {}),
            ...(typeof opts.streakActiveToday === 'boolean' ? { streakActiveToday: opts.streakActiveToday } : {}),
            ...(typeof opts.streakLost === 'boolean' ? { streakLost: opts.streakLost } : {}),
            ...(typeof opts.daysSinceLastOutfit === 'number' ? { daysSinceLastOutfit: opts.daysSinceLastOutfit } : {}),
            date:
              opts.date ||
              (() => {
                const now = new Date();
                return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
              })(),
          }).catch(() => null);
        } else {
          bridge.reloadWidget().catch(() => null);
        }
      }
    }
  } catch (err) {
    // Non-blocking background sync
    console.warn('[syncNativeWidget] Notice:', err);
  }
}
