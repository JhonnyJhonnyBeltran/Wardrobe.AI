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
import { recordDailyActivity } from '@/lib/notifications/dailyActivityTracker';
import { getNotificationUiCopy } from '@/lib/notifications/notificationCopy';
import { useLanguageStore } from '@/store/languageStore';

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
            // Record that the user opened the app today so redundant reminders are cancelled for today
            recordDailyActivity('openedApp', { isPro: Boolean((user as any)?.isPro), skipResync: true });
            // Ensure native iOS smart background reminders are synced in UNUserNotificationCenter
            setupNativeBackgroundReminders(false, undefined, Boolean((user as any)?.isPro));
          }).catch(() => {});
        }
      }).catch(() => {});
    }
  }, []);

  // Initialize periodic 3-hour smart reminders
  usePeriodicReminders();

  // Initialize native APNs push notifications on iOS
  useEffect(() => {
    if (!user?.id) return;
    import('@/lib/notifications/nativePush')
      .then(({ setupNativePushNotifications }) => {
        setupNativePushNotifications(user.id);
      })
      .catch(() => {});
  }, [user?.id]);

  // Auto-sync widget for today on app launch
  useEffect(() => {
    if (!user?.id) return;
    (async () => {
      try {
        const { supabase } = await import('@/lib/supabase/client');
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        const todayStr = `${y}-${m}-${d}`;

        const { data } = await (supabase as any)
          .from('calendar_outfits')
          .select(`
            id,
            date,
            created_at,
            outfits (
              id,
              name,
              image_url,
              outfit_items (
                position_x,
                position_y,
                scale,
                rotation,
                layer_order,
                clothing_item:clothing_items (name, category, image_url)
              )
            )
          `)
          .eq('user_id', user.id)
          .eq('date', todayStr)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        const activeLook = data?.outfits;
        const mappedItems = (activeLook?.outfit_items || [])
          .filter((oi: any) => oi?.clothing_item?.image_url)
          .map((oi: any) => ({
            name: oi.clothing_item.name || null,
            category: oi.clothing_item.category || null,
            image_url: oi.clothing_item.image_url,
            position_x: oi.position_x,
            position_y: oi.position_y,
            scale: oi.scale,
            rotation: oi.rotation,
            layer_order: oi.layer_order,
          }));
        const imgUrl = activeLook?.image_url || mappedItems[0]?.image_url || null;
        const { syncNativeWidget } = await import('@/lib/widgets/syncWidget');
        syncNativeWidget({
          userId: user.id,
          hasOutfit: Boolean(activeLook),
          outfitId: activeLook?.id || null,
          outfitName: activeLook?.name || null,
          outfitImageUrl: imgUrl,
          outfitItems: mappedItems.length > 0 ? mappedItems : null,
          date: todayStr,
        });
      } catch (err) {
        console.warn('[RealtimeProvider] Widget boot sync notice:', err);
      }
    })();
  }, [user?.id]);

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

        const uiCopy = getNotificationUiCopy(useLanguageStore.getState().language);
        sendSystemNotification({
          title: notification.title || 'Klozet',
          body: notification.message || uiCopy.defaultFallbackBody,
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
