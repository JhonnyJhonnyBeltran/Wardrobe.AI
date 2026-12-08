import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { motion, useReducedMotion } from 'framer-motion';

import NavbarKlozetLogo from './NavbarKlozetLogo';
import { NavHomeIcon, NavSearchIcon, NavHeartIcon, NavProfileIcon } from './NavIcons';
import { useUiStore } from '@/store/uiStore';
import { useRealtimeStore, selectUnreadCount } from '@/store/realtimeStore';
import { useTranslation } from '@/lib/i18n/useTranslation';
import NotificationsPopover from './Notifications/NotificationsPopover';

interface NavItem {
  href: string;
  labelKey: 'home' | 'closet' | 'create' | 'social' | 'profile' | 'search' | 'notifications';
  renderIcon?: (active: boolean) => React.ReactNode;
  isLogoMark?: boolean;
  action?: (e?: any) => void;
}

export default function Sidebar() {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const { t } = useTranslation();

  // State for popover
  const [showNotifications, setShowNotifications] = useState(false);

  // Notification count
  const notificationUnreadCount = useRealtimeStore(selectUnreadCount);

  const navItems: NavItem[] = [
    { href: '/feed', labelKey: 'home', renderIcon: (active) => <NavHomeIcon active={active} className="w-[26px] h-[26px]" /> },
    { href: '/search', labelKey: 'search', renderIcon: (active) => <NavSearchIcon active={active} className="w-[26px] h-[26px]" /> },
    { href: '/closet', labelKey: 'closet', isLogoMark: true },
    {
      href: '#',
      labelKey: 'notifications',
      renderIcon: (active) => <NavHeartIcon active={active} className="w-[26px] h-[26px]" />,
      action: (e) => {
        e?.preventDefault();
        setShowNotifications(prev => {
          const next = !prev;
          if (next) {
            useRealtimeStore.getState().markActivityAsViewed();
          }
          return next;
        });
      }
    },
    { href: '/profile', labelKey: 'profile', renderIcon: (active) => <NavProfileIcon active={active} className="w-[26px] h-[26px]" /> },
  ];

  // Helper to get badge count for each nav item
  const getBadgeCount = (labelKey: string): number => {
    if (labelKey === 'notifications') return notificationUnreadCount;
    return 0;
  };

  const { isTabBarHidden: storeTabBarHidden } = useUiStore();

  const activeGlow = (
    <motion.div
      layoutId="sidebarActiveGlow"
      aria-hidden="true"
      transition={
        prefersReducedMotion
          ? { duration: 0.12 }
          : { type: 'spring', stiffness: 360, damping: 32, mass: 0.72 }
      }
      className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden"
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_76%_76%_at_50%_50%,rgba(0,0,0,0.065)_0%,rgba(0,0,0,0.02)_52%,transparent_80%)] dark:bg-[radial-gradient(ellipse_78%_78%_at_50%_50%,rgba(255,255,255,0.16)_0%,rgba(255,255,255,0.05)_52%,transparent_80%)]" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[56%] h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-white/90 to-transparent dark:via-white/50" />
    </motion.div>
  );

  return (
    <>
      <aside className={`${(storeTabBarHidden || pathname === '/create') ? 'hidden' : 'hidden md:flex flex-col w-[72px] min-w-[72px] max-w-[72px] shrink-0 h-screen sticky top-0 bg-[var(--background)]/90 backdrop-blur-md border-r border-[var(--border-color)] dark:border-white/[0.08] z-[5001] items-center py-6 will-change-transform isolate transition-all duration-300'}`}>
        {/* Nav Items */}
        <nav className="flex-1 flex flex-col gap-5 w-full items-center">
          {navItems.map((item) => {
            const isActive = item.labelKey === 'notifications'
              ? showNotifications
              : (pathname === item.href || (item.href !== '/feed' && item.href !== '#' && pathname.startsWith(item.href + '/')));

            const badgeCount = getBadgeCount(item.labelKey);

            return (
              <div key={item.labelKey} className="relative group">
                {item.action ? (
                  <button
                    id={item.labelKey === 'notifications' ? 'notifications-nav-btn' : undefined}
                    aria-label={t.nav[item.labelKey]}
                    onClick={item.action}
                    className={`relative flex items-center justify-center w-12 h-12 rounded-2xl transition-colors duration-150 cursor-pointer
                      ${isActive
                        ? 'text-[var(--brand-pink,#FF66C4)]'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-black dark:hover:text-white'
                      }`}
                  >
                    {isActive && activeGlow}
                    <motion.div
                      whileTap={prefersReducedMotion ? undefined : { scaleX: 1.08, scaleY: 0.92 }}
                      transition={{ duration: 0.09 }}
                      className="relative z-10 flex items-center justify-center pointer-events-none"
                    >
                      {item.renderIcon?.(isActive)}

                      {badgeCount > 0 && (
                        <motion.span
                          initial={{ scale: 0 }}
                          animate={{ scale: [0, 1.3, 1] }}
                          transition={{ type: 'spring', stiffness: 550, damping: 20 }}
                          aria-hidden="true"
                          className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--brand-pink,#FF66C4)] ring-2 ring-[var(--background)] shadow-[0_0_8px_rgba(255,102,196,0.55)]"
                        />
                      )}
                    </motion.div>
                  </button>
                ) : (
                  <Link
                    href={item.href}
                    aria-label={t.nav[item.labelKey]}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative flex items-center justify-center w-12 h-12 rounded-2xl transition-colors duration-150 cursor-pointer
                      ${isActive
                        ? 'text-[var(--brand-pink,#FF66C4)]'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-black dark:hover:text-white'
                      }`}
                  >
                    {isActive && activeGlow}
                    <motion.div
                      whileTap={prefersReducedMotion ? undefined : { scaleX: 1.08, scaleY: 0.92 }}
                      transition={{ duration: 0.09 }}
                      className="relative z-10 flex items-center justify-center"
                    >
                      {item.isLogoMark ? (
                        <div className="relative w-[46px] h-[28px] flex items-center justify-center">
                          <NavbarKlozetLogo isActive={isActive} />
                        </div>
                      ) : (
                        <>
                          {item.renderIcon?.(isActive)}

                          {badgeCount > 0 && item.labelKey !== 'search' && (
                            <motion.span
                              initial={{ scale: 0 }}
                              animate={{ scale: [0, 1.3, 1] }}
                              transition={{ type: 'spring', stiffness: 550, damping: 20 }}
                              aria-hidden="true"
                              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--brand-pink,#FF66C4)] ring-2 ring-[var(--background)] shadow-[0_0_8px_rgba(255,102,196,0.55)]"
                            />
                          )}
                        </>
                      )}
                    </motion.div>
                  </Link>
                )}

                {/* Tooltip */}
                <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-[var(--background-secondary)] text-[var(--foreground)] border border-[var(--border-color)] text-xs rounded-lg shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-50">
                  {t.nav[item.labelKey]}
                </div>
              </div>
            );
          })}
        </nav>
      </aside>

      {/* Desktop Notifications Popover */}
      <NotificationsPopover
        isOpen={showNotifications}
        onClose={() => setShowNotifications(false)}
      />
    </>
  );
}
