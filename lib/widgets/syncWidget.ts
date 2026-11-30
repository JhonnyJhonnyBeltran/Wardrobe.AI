import { Capacitor } from '@capacitor/core';

export interface WidgetSnapshotSyncOptions {
  userId?: string | null;
  hasOutfit?: boolean;
  outfitName?: string | null;
  outfitImageUrl?: string | null;
  city?: string | null;
  tempC?: number | null;
  condition?: string | null;
  date?: string | null;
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

    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios') {
      const bridge = (window as any).Capacitor?.Plugins?.KlozetWidgetBridge;
      if (bridge) {
        if (effectiveUserId) {
          bridge.syncUser({ userId: effectiveUserId }).catch(() => null);
        }

        if (opts.hasOutfit !== undefined || opts.outfitName || opts.city) {
          bridge.updateWidgetSnapshot({
            userId: effectiveUserId || '',
            hasOutfit: opts.hasOutfit ?? false,
            outfitName: opts.outfitName || '',
            outfitImageUrl: opts.outfitImageUrl || '',
            city: opts.city || 'Sevilla',
            tempC: typeof opts.tempC === 'number' ? opts.tempC : 20,
            condition: opts.condition || 'sunny',
            date: opts.date || new Date().toISOString().split('T')[0],
          }).catch(() => null);
        } else {
          bridge.reloadWidget().catch(() => null);
        }
      }
    }

    // Also update server-side widget cache
    const bodyPayload = {
      userId: effectiveUserId,
      ...opts,
    };

    fetch('/api/widgets/today', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
      cache: 'no-store',
    }).catch(() => null);
  } catch (err) {
    // Non-blocking background sync
    console.warn('[syncNativeWidget] Notice:', err);
  }
}
