'use client';

/**
 * NotificationToast - In-App Live Notification Banner (Dynamic Island / Apple Glass style)
 * Pops up smoothly at the top of the screen when a new follow, like, or comment arrives
 * while the user is actively using the app on mobile or desktop.
 */

import React, { memo, useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, UserPlus, MessageCircle, Sparkles, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRealtimeStore } from '@/store/realtimeStore';
import { useNotificationSettingsStore } from '@/store/notificationSettingsStore';
import type { Notification } from '@/lib/realtime';
import { haptics } from '@/lib/haptic';

interface ToastItemProps {
  notification: Notification;
  onDismiss: (id: string) => void;
  duration?: number;
}

const NotificationBanner = memo(function NotificationBanner({
  notification,
  onDismiss,
  duration = 4500,
}: ToastItemProps) {
  const router = useRouter();
  const markAsRead = useRealtimeStore((state) => state.markAsRead);

  useEffect(() => {
    try {
      haptics.notification();
    } catch {}

    const timer = setTimeout(() => {
      onDismiss(notification.id);
    }, duration);

    return () => clearTimeout(timer);
  }, [notification.id, duration, onDismiss]);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    markAsRead(notification.id);
    onDismiss(notification.id);

    const targetUrl =
      typeof notification.data?.targetUrl === 'string'
        ? (notification.data.targetUrl as string)
        : notification.type === 'like' || notification.type === 'comment'
        ? `/post/${(notification.data as any)?.post_id || (notification as any).postId || notification.entity_id || ''}`
        : notification.actor_id
        ? `/profile/${notification.actor_id}`
        : '/notifications';

    if (targetUrl) {
      router.push(targetUrl);
    }
  };

  const senderName =
    notification.sender?.username ||
    (notification as any).actor?.username ||
    (notification as any).actor?.name ||
    'Alguien';

  const avatarUrl =
    notification.sender?.avatar_url ||
    (notification as any).actor?.avatar ||
    '/klozet-logo-dark.png';

  const getIcon = () => {
    switch (notification.type as string) {
      case 'like':
        return <Heart className="w-3 h-3 text-white fill-white" />;
      case 'comment':
        return <MessageCircle className="w-3 h-3 text-white fill-white" />;
      case 'follow':
      case 'follow_request':
      case 'follow_accepted':
      case 'new_follower':
        return <UserPlus className="w-3 h-3 text-white fill-white" />;
      default:
        return <Sparkles className="w-3 h-3 text-white" />;
    }
  };

  const getBadgeColor = () => {
    switch (notification.type as string) {
      case 'like':
        return 'bg-[var(--brand-pink)]';
      case 'comment':
        return 'bg-blue-500';
      case 'follow':
      case 'follow_request':
      case 'follow_accepted':
      case 'new_follower':
        return 'bg-[var(--brand-pink)]';
      default:
        return 'bg-[var(--brand-pink)]';
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -45, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -30, scale: 0.95 }}
      transition={{ type: 'spring', damping: 26, stiffness: 380 }}
      drag="y"
      dragConstraints={{ top: -80, bottom: 0 }}
      onDragEnd={(_, info) => {
        if (info.offset.y < -20) {
          onDismiss(notification.id);
        }
      }}
      onClick={handleClick}
      className="w-full pointer-events-auto cursor-pointer"
    >
      <div className="relative mx-auto flex items-center gap-3 p-3 rounded-2xl bg-black/85 dark:bg-[#121218]/90 text-white backdrop-blur-2xl border border-white/15 shadow-[0_16px_40px_rgba(0,0,0,0.45)] active:scale-[0.98] transition-transform">
        {/* Avatar with indicator */}
        <div className="relative shrink-0">
          <img
            src={avatarUrl}
            alt={senderName}
            className="w-10 h-10 rounded-full object-cover border border-white/20 bg-white/5"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = '/klozet-logo-dark.png';
            }}
          />
          <div
            className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full ${getBadgeColor()} flex items-center justify-center border-2 border-black/80 shadow-sm`}
          >
            {getIcon()}
          </div>
        </div>

        {/* Text body */}
        <div className="flex-1 min-w-0 pr-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white truncate max-w-[160px] sm:max-w-[200px]">
              @{senderName}
            </span>
            <span className="text-[10px] text-white/50 shrink-0">Justo ahora</span>
          </div>
          <p className="text-xs text-white/80 line-clamp-1 leading-snug mt-0.5">
            {notification.message || notification.title || 'Nueva notificación en Klozet'}
          </p>
        </div>

        {/* Thumbnail if post exists */}
        {Boolean((notification as any).image || (notification.data as any)?.image_url) && (
          <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-white/10 bg-white/5">
            <img
              src={((notification as any).image || (notification.data as any)?.image_url) as string}
              alt="Post"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Close button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss(notification.id);
          }}
          className="w-6 h-6 flex items-center justify-center rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors shrink-0 -mr-1"
          aria-label="Cerrar notificación"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </motion.div>
  );
});

export const NotificationToastContainer = memo(function NotificationToastContainer({
  duration = 4500,
}: {
  duration?: number;
  position?: string;
  maxVisible?: number;
}) {
  const notifications = useRealtimeStore((state) => state.notifications);
  const { settings, isNotificationTypeAllowed } = useNotificationSettingsStore();
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const seenIdsRef = useRef<Set<string>>(new Set());

  // Find the freshest unread and undismissed notification (< 40s old)
  const activeNotification = useMemo(() => {
    if (!settings.popupToasts) return null;
    const now = Date.now();

    return (
      notifications.find((n) => {
        if (n.read || dismissedIds.has(n.id) || !isNotificationTypeAllowed(n.type)) return false;
        if (n.created_at) {
          const diff = now - new Date(n.created_at).getTime();
          if (diff > 45 * 1000) return false;
        }
        return true;
      }) || null
    );
  }, [notifications, dismissedIds, settings.popupToasts, isNotificationTypeAllowed]);

  // Handle incoming custom event as fallback
  const [eventNotification, setEventNotification] = useState<Notification | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleCustomNotif = (e: any) => {
      const notif = e.detail as Notification;
      if (notif && notif.id && !seenIdsRef.current.has(notif.id)) {
        seenIdsRef.current.add(notif.id);
        if (settings.popupToasts && isNotificationTypeAllowed(notif.type)) {
          setEventNotification(notif);
        }
      }
    };

    window.addEventListener('klozet:new_notification', handleCustomNotif);
    return () => {
      window.removeEventListener('klozet:new_notification', handleCustomNotif);
    };
  }, [settings.popupToasts, isNotificationTypeAllowed]);

  const handleDismiss = useCallback((id: string) => {
    setDismissedIds((prev) => new Set(prev).add(id));
    setEventNotification((curr) => (curr?.id === id ? null : curr));
  }, []);

  const displayedNotification = activeNotification || eventNotification;

  if (!displayedNotification) return null;

  return (
    <aside
      aria-label="Avisos"
      className="fixed top-3 sm:top-5 left-1/2 -translate-x-1/2 z-[9999] w-[calc(100%-2rem)] max-w-sm sm:max-w-md pointer-events-none pt-safe"
    >
      <AnimatePresence mode="wait">
        <NotificationBanner
          key={displayedNotification.id}
          notification={displayedNotification}
          onDismiss={handleDismiss}
          duration={duration}
        />
      </AnimatePresence>
    </aside>
  );
});

export default NotificationToastContainer;
