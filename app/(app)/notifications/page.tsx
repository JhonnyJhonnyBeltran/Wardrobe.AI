'use client';

/**
 * Activity Page (Notifications)
 * Displays likes, follows, and system prompts localized to the active app language.
 */

import NotificationList from '@/components/Notifications/NotificationList';
import { useEffect } from 'react';
import { useRealtimeStore } from '@/store/realtimeStore';
import { useLanguageStore } from '@/store/languageStore';
import { getNotificationUiCopy } from '@/lib/notifications/notificationCopy';

export default function NotificationsPage() {
  const language = useLanguageStore((state) => state.language);
  const copy = getNotificationUiCopy(language);

  useEffect(() => {
    useRealtimeStore.getState().markActivityAsViewed();
  }, []);

  return (
    <div className="min-h-screen bg-[var(--background)] pb-24 flex flex-col w-full">
      <header className="sticky top-0 z-30 apple-glass-bar pt-safe px-4 min-h-[calc(3.5rem+env(safe-area-inset-top,0px))] flex items-center justify-center">
        <h1 className="font-display text-xl font-bold tracking-tight text-[var(--foreground)] select-none">
          {copy.pageTitle}
        </h1>
      </header>

      {/* Full width container for the list */}
      <div className="flex-1 w-full max-w-2xl mx-auto">
        <NotificationList />
      </div>
    </div>
  );
}
