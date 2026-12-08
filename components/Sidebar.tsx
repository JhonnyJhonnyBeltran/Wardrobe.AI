import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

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

  // Optimistic active path so the appear animation runs instantaneously on click (0ms Doherty threshold)
  const [activePath, setActivePath] = useState(pathname);
  const [showNotifications, setShowNotifications] = useState(false);

  useEffect(() => {
    setActivePath(pathname);
  }, [pathname]);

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

  const renderAppearGlow = (isActive: boolean, key: string) => (
    <AnimatePresence>
      {isActive && (
        <motion.div
          key={`sidebar-glow-${key}`}
          aria-hidden="true"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0, transition: { duration: 0.1 } }
              : { opacity: 0, scale: 0.86, transition: { duration: 0.13, ease: [0.7, 0, 0.84, 0] } }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0.12 }
              : { duration: 0.24, ease: [0.16, 1, 0.3, 1] }
          }
          className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden"
        >
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_78%_78%_at_50%_46%,rgba(255,255,255,0.9)_0%,rgba(0,0,0,0.055)_54%,transparent_82%)] dark:bg-[radial-gradient(ellipse_78%_78%_at_50%_46%,rgba(255,255,255,0.18)_0%,rgba(255,255,255,0.06)_52%,transparent_82%)]" />
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[56%] h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-white/95 to-transparent dark:via-white/60" />
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <aside className={`${(storeTabBarHidden || pathname === '/create') ? 'hidden' : 'hidden md:flex flex-col w-[72px] min-w-[72px] max-w-[72px] shrink-0 h-screen sticky top-0 bg-[var(--background)]/90 backdrop-blur-md border-r border-[var(--border-color)] dark:border-white/[0.08] z-[5001] items-center py-6 will-change-transform isolate transition-all duration-300'}`}>
        {/* Nav Items */}
        <nav className="flex-1 flex flex-col gap-5 w-full items-center">
          {navItems.map((item) => {
            const isRouteActive =
              activePath === item.href ||
              (item.href !== '/feed' && item.href !== '#' && activePath.startsWith(item.href + '/'));
            const isActive = item.labelKey === 'notifications'
              ? showNotifications
              : (!showNotifications && isRouteActive);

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
                    {renderAppearGlow(isActive, item.labelKey)}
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
                    prefetch={true}
                    onClick={() => {
                      setShowNotifications(false);
                      setActivePath(item.href);
                    }}
                    aria-label={t.nav[item.labelKey]}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative flex items-center justify-center w-12 h-12 rounded-2xl transition-colors duration-150 cursor-pointer
                      ${isActive
                        ? 'text-[var(--brand-pink,#FF66C4)]'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-black dark:hover:text-white'
                      }`}
                  >
                    {renderAppearGlow(isActive, item.labelKey)}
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
