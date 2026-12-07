import { Capacitor } from '@capacitor/core';
import { supabase } from '@/lib/supabase/client';

const DEVICE_TOKEN_STORAGE_KEY = 'klozet_apns_device_token_v1';

let listenersAttached = false;
let cachedDeviceToken: string | null = null;

async function syncTokenToBackend(token: string, explicitUserId?: string | null): Promise<void> {
  if (!token || typeof window === 'undefined') return;
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const accessToken = session?.access_token;
    const userId = explicitUserId || session?.user?.id;
    if (!userId && !accessToken) return;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    await fetch('/api/notifications/register-device', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({
        token,
        platform: Capacitor.getPlatform(),
        userId: userId || undefined,
      }),
    });
  } catch (err) {
    console.warn('[NativePush] Failed to save device token on server:', err);
  }
}

/**
 * Initializes APNs remote push notifications on native iOS devices.
 * IMPORTANT: Listeners MUST be attached BEFORE calling PushNotifications.register()
 * so early registration callbacks on warm devices are never dropped.
 */
export async function setupNativePushNotifications(userId?: string | null): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!Capacitor.isNativePlatform()) return;

  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');

    let permStatus = await PushNotifications.checkPermissions();
    if (permStatus.receive === 'prompt' || permStatus.receive === 'prompt-with-rationale') {
      permStatus = await PushNotifications.requestPermissions();
    }

    if (permStatus.receive !== 'granted') {
      console.log('[NativePush] Push notification permission not granted:', permStatus.receive);
      return;
    }

    if (!listenersAttached) {
      listenersAttached = true;

      // Attach listeners FIRST before calling register()
      await PushNotifications.addListener('registration', async (token) => {
        if (!token?.value) return;
        cachedDeviceToken = token.value;
        try {
          localStorage.setItem(DEVICE_TOKEN_STORAGE_KEY, token.value);
        } catch {}
        console.log('[NativePush] APNs Device Token received:', token.value.slice(0, 12) + '...');
        await syncTokenToBackend(token.value, userId);
      });

      await PushNotifications.addListener('registrationError', (error) => {
        console.warn('[NativePush] APNs registration error:', error);
      });

      await PushNotifications.addListener('pushNotificationReceived', (notification) => {
        console.log('[NativePush] Notification received in foreground:', notification);
      });

      await PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
        const data = notification.notification.data;
        const targetUrl = data?.url || data?.targetUrl || '/notifications';
        if (typeof window !== 'undefined' && targetUrl) {
          window.location.href = targetUrl;
        }
      });
    }

    // Re-sync any cached token immediately with current authenticated user
    const existingToken =
      cachedDeviceToken ||
      (() => {
        try {
          return localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY);
        } catch {
          return null;
        }
      })();

    if (existingToken && userId) {
      syncTokenToBackend(existingToken, userId).catch(() => {});
    }

    // Register with Apple Push Notification service (APNs)
    await PushNotifications.register();
  } catch (err) {
    console.warn('[NativePush] Initialization error:', err);
  }
}
