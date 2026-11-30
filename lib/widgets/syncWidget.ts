import { Capacitor } from '@capacitor/core';

/**
 * Syncs the authenticated user ID and triggers an immediate refresh
 * of the native iOS WidgetKit extension (es.klozet.app.KlozetWidgets).
 */
export async function syncNativeWidget(userId?: string | null) {
  if (typeof window === 'undefined') return;

  try {
    const effectiveUserId = userId || (window as any)?.__klozet_user_id;

    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios') {
      const bridge = (window as any).Capacitor?.Plugins?.KlozetWidgetBridge;
      if (bridge && effectiveUserId) {
        await bridge.syncUser({ userId: effectiveUserId });
      }
    }

    // Refresh backend widget cache
    const endpoint = effectiveUserId
      ? `/api/widgets/today?userId=${encodeURIComponent(effectiveUserId)}`
      : '/api/widgets/today';
    fetch(endpoint, { cache: 'no-store' }).catch(() => null);
  } catch (err) {
    // Non-blocking background sync
    console.warn('[syncNativeWidget] Notice:', err);
  }
}
