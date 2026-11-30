import { Capacitor } from '@capacitor/core';

let isRegistered = false;

/**
 * Initializes APNs remote push notifications on native iOS devices.
 * Requests user permission, obtains APNs device token, and sends it to the backend.
 */
export async function setupNativePushNotifications(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!Capacitor.isNativePlatform()) return;
  if (isRegistered) return;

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

    // Register with Apple Push Notification service (APNs)
    await PushNotifications.register();
    isRegistered = true;

    // Listen for APNs Device Token
    await PushNotifications.addListener('registration', async (token) => {
      console.log('[NativePush] APNs Device Token received:', token.value);
      try {
        await fetch('/api/notifications/register-device', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: token.value,
            platform: Capacitor.getPlatform(),
          }),
        });
      } catch (err) {
        console.warn('[NativePush] Failed to save device token on server:', err);
      }
    });

    // Listen for registration errors
    await PushNotifications.addListener('registrationError', (error) => {
      console.warn('[NativePush] APNs registration error:', error);
    });

    // Handle notifications received while app is in foreground
    await PushNotifications.addListener('pushNotificationReceived', (notification) => {
      console.log('[NativePush] Notification received in foreground:', notification);
    });

    // Handle user tapping on a notification banner
    await PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
      const data = notification.notification.data;
      const targetUrl = data?.url || data?.targetUrl || '/notifications';
      if (typeof window !== 'undefined' && targetUrl) {
        window.location.href = targetUrl;
      }
    });
  } catch (err) {
    console.warn('[NativePush] Initialization error:', err);
  }
}
