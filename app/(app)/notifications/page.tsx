'use client';

/**
 * Activity Page (Notifications)
 * Displays likes, follows, and system prompts.
 * Uses the shared NotificationList component without swipe-to-navigate on mobile.
 */

import NotificationList from '@/components/Notifications/NotificationList';
import { useEffect } from 'react';
import { useRealtimeStore } from '@/store/realtimeStore';

export default function NotificationsPage() {
  useEffect(() => {
    useRealtimeStore.getState().markActivityAsViewed();
  }, []);

  return (
    <div className="min-h-screen bg-[var(--background)] pb-24 flex flex-col w-full">
      <header className="sticky top-0 z-30 apple-glass-bar pt-safe px-4 min-h-[calc(3.5rem+env(safe-area-inset-top,0px))] flex items-center justify-center">
        <h1 className="font-display text-xl font-bold tracking-tight text-[var(--foreground)] select-none">Actividad</h1>
      </header>

      {/* Full width container for the list */}
      <div className="flex-1 w-full max-w-2xl mx-auto">
        <NotificationList />
      </div>
    </div>
  );
}
