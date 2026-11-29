'use client';

/**
 * NotificationToast - No in-app popup banners.
 * Per Klozet standards, visual notification indicator inside the app
 * is strictly the pink dot badge on the Heart icon (Sidebar / TabBar).
 * System notifications are dispatched to OS level (iOS notification tray / desktop).
 */

import { memo } from 'react';

export const NotificationToastContainer = memo(function NotificationToastContainer(_props: {
  duration?: number;
  position?: string;
  maxVisible?: number;
}) {
  return null;
});

export default NotificationToastContainer;
