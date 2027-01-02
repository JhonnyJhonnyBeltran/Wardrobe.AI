import { Capacitor } from '@capacitor/core';
import { resolveToAbsoluteUrl } from '@/lib/widgets/syncWidget';

export type OfflineVaultSection =
  | 'closetItems'
  | 'outfits'
  | 'feedPosts'
  | 'profile'
  | 'streak'
  | 'calendarToday'
  | 'calendarMonth'
  | 'weather'
  | 'trips';

const pendingVaultTimers = new Map<OfflineVaultSection, ReturnType<typeof setTimeout>>();
const lastSyncedVaultPayload = new Map<OfflineVaultSection, string>();

/**
 * Mirrors key app content (wardrobe garments, outfits, feed posts, profile, streak, today's look)
 * into the native iOS Offline Vault (Application Support + downsampled local JPEG thumbnails)
 * so the app opens with real cached content & full tab navigation even in Airplane Mode.
 * Deferred & deduplicated so it never blocks the main thread during scrolling or navigation.
 */
export function syncOfflineVaultSection(
  section: OfflineVaultSection,
  data: any,
  rawImageUrls: Array<string | null | undefined> = []
): void {
  if (typeof window === 'undefined') return;
  if (!Capacitor.isNativePlatform()) return;

  const existing = pendingVaultTimers.get(section);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    pendingVaultTimers.delete(section);
    try {
      const bridge = (window as any).Capacitor?.Plugins?.KlozetWidgetBridge;
      if (!bridge || typeof bridge.saveOfflineCache !== 'function') return;

      const payload = JSON.stringify(data);
      if (lastSyncedVaultPayload.get(section) === payload) return;
      lastSyncedVaultPayload.set(section, payload);

      const imageUrls = Array.from(
        new Set(
          rawImageUrls
            .map((u) => resolveToAbsoluteUrl(u))
            .filter((u): u is string => Boolean(u && u.startsWith('http')))
        )
      ).slice(0, 36);

      bridge
        .saveOfflineCache({
          section,
          payload,
          imageUrls,
        })
        .catch(() => null);
    } catch {
      // Non-blocking background sync
    }
  }, 200);

  pendingVaultTimers.set(section, timer);
}

/**
 * Permanently wipes the native iOS Offline Vault, cached images, URLCache, and widget snapshot.
 * Must be called on account deletion and sign-out so previous user data never flashes offline.
 */
export async function clearNativeOfflineVault(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!Capacitor.isNativePlatform()) return;

  try {
    const bridge = (window as any).Capacitor?.Plugins?.KlozetWidgetBridge;
    if (bridge && typeof bridge.clearOfflineCache === 'function') {
      await bridge.clearOfflineCache().catch(() => null);
    }
  } catch {
    // Ignore bridge errors on cleanup
  }
}
