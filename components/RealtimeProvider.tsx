'use client';

/**
 * RealtimeProvider
 * Componente que inicializa el sistema de tiempo real,
 * recordatorios periódicos cada 3 horas y notificaciones de escritorio.
 */

import { useEffect } from 'react';
import { useRealtime } from '@/lib/hooks/useRealtime';
import { usePeriodicReminders } from '@/lib/hooks/usePeriodicReminders';
import { useUser } from '@/store/userStore';
import { useNotificationSettingsStore } from '@/store/notificationSettingsStore';
import { sendSystemNotification, requestSystemNotificationPermission } from '@/lib/notifications/desktopNotification';
import { setupNativeBackgroundReminders } from '@/lib/notifications/nativeSchedule';

interface RealtimeProviderProps {
  children: React.ReactNode;
  /** Mostrar notificaciones toast automáticamente */
  showToasts?: boolean;
  /** Callback para notificaciones personalizadas */
  onNotification?: (notification: import('@/lib/realtime').Notification) => void;
}

export function RealtimeProvider({ 
  children, 
  showToasts = true,
  onNotification 
}: RealtimeProviderProps) {
  const { user } = useUser();
  const { settings, isNotificationTypeAllowed } = useNotificationSettingsStore();

  // Register service worker for mobile/desktop native push notifications
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          console.log('[ServiceWorker] Registered with scope:', registration.scope);
        })
        .catch((err) => {
          console.warn('[ServiceWorker] Registration failed:', err);
        });
    }

    // Native Capacitor Local Notifications Click Listener (iOS & Android)
    if (typeof window !== 'undefined') {
      import('@capacitor/core').then(({ Capacitor }) => {
        if (Capacitor.isNativePlatform()) {
          import('@capacitor/local-notifications').then(({ LocalNotifications }) => {
            LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
              const url = action.notification.extra?.url || '/notifications';
              if (url && typeof window !== 'undefined') {
                window.location.href = url;
              }
            });
            // Ensure native iOS background reminders are scheduled in UNUserNotificationCenter
            setupNativeBackgroundReminders();
          }).catch(() => {});
        }
      }).catch(() => {});
    }
  }, []);

  // Initialize periodic 3-hour smart reminders
  usePeriodicReminders();

  // Initialize realtime listener with desktop/mobile system notification support
  useRealtime({
    autoConnect: !!user?.id,
    onNotification: (notification) => {
      // Check user preferences
      if (!isNotificationTypeAllowed(notification.type)) {
        return;
      }

      // Show native desktop/mobile system notification (iOS Notification Center / Desktop OS tray)
      if (settings.popupToasts) {
        const targetUrl: string = typeof notification.data?.targetUrl === 'string'
          ? notification.data.targetUrl
          : (
            notification.type === 'like' || notification.type === 'comment'
              ? `/post/${notification.data?.post_id || (notification as any).postId || (notification as any).entity_id || ''}`
              : notification.actor_id
              ? `/profile/${notification.actor_id}`
              : '/notifications'
          );

        sendSystemNotification({
          title: notification.title || 'Klozet',
          body: notification.message || 'Tienes nueva actividad en Klozet',
          icon: notification.sender?.avatar_url || (notification as any).actor?.avatar || '/klozet-logo-dark.png',
          badge: '/klozet-logo-dark.png',
          tag: notification.id,
          data: { url: targetUrl }
        });
      }

      // Call custom handler
      onNotification?.(notification);
    },
  });

  // Auto-request desktop/mobile notification permission if setting is on and user is authenticated
  useEffect(() => {
    if (typeof window !== 'undefined' && user && settings.popupToasts) {
      requestSystemNotificationPermission().catch(() => {});
    }
  }, [user, settings.popupToasts]);

  return <>{children}</>;
}

export default RealtimeProvider;
