'use client';

/**
 * TabBar - Floating Apple-Style Mobile Navigation
 * Barra de navegación móvil flotante estilo cápsula de vidrio Apple (.apple-glass-bar).
 * - Iconos Apple sobrios en reposo (zinc-500, strokeWidth: 1.8).
 * - Icono activo teñido en rosa de marca (#FF66C4) con mayor grosor de trazo (strokeWidth: 2.6).
 * - Cápsula activa animada con física spring de Apple (layoutId).
 * - Navegación optimista instantánea (1 solo toque, sin retraso ni bloqueos).
 * - Logo central interactivo con ciclo klzt -> k -> klozet cada 15s (NavbarKlozetLogo).
 * - Badges reactivos para notificaciones con física spring.
 */

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Home, Search, Heart, UserRound } from 'lucide-react';
import { useUiStore } from '@/store/uiStore';
import { useRealtimeStore, selectUnreadCount } from '@/store/realtimeStore';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { triggerHaptic } from '@/lib/haptic';
import NavbarKlozetLogo from './NavbarKlozetLogo';

interface TabItem {
  href: string;
  labelKey: 'home' | 'closet' | 'create' | 'social' | 'profile' | 'search' | 'notifications';
  icon: React.ReactNode;
  isLogoMark?: boolean;
}

export default function TabBar() {
  const router = useRouter();
  const pathname = usePathname();
  const [activeTab, setActiveTab] = useState(pathname);
  const { isTabBarHidden: storeTabBarHidden } = useUiStore();
  const { t } = useTranslation();

  useEffect(() => {
    setActiveTab(pathname);
  }, [pathname]);

  const notificationUnreadCount = useRealtimeStore(selectUnreadCount);

  const tabs: TabItem[] = [
    { href: '/feed', labelKey: 'home', icon: <Home /> },
    { href: '/search', labelKey: 'search', icon: <Search /> },
    { href: '/closet', labelKey: 'closet', icon: null, isLogoMark: true },
    { href: '/notifications', labelKey: 'notifications', icon: <Heart /> },
    { href: '/profile', labelKey: 'profile', icon: <UserRound /> },
  ];

  // Hide TabBar on deep flows: Outfit Canvas, Kloe Chat, Profile Settings, Full-Screen Paywall
  const hideTabBar =
    storeTabBarHidden ||
    pathname === '/create' ||
    pathname === '/premium' ||
    pathname.startsWith('/closet/kloe') ||
    pathname.startsWith('/closet/klosy') ||
    pathname === '/closy' ||
    pathname.startsWith('/profile/settings');

  if (hideTabBar) return null;

  const getBadgeCount = (labelKey: string): number => {
    if (labelKey === 'notifications') return notificationUnreadCount;
    return 0;
  };

  const hasBadge = (labelKey: string): boolean => {
    return getBadgeCount(labelKey) > 0 && labelKey !== 'search';
  };

  const handleTabClick = (e: React.MouseEvent, href: string) => {
    if (href === '/notifications') {
      useRealtimeStore.getState().markActivityAsViewed();
    }
    if (href !== activeTab) {
      setActiveTab(href);
      try {
        triggerHaptic('medium');
      } catch {}
    } else {
      e.preventDefault();
      try {
        triggerHaptic('light');
      } catch {}
    }
  };

  return (
    <>
      {/* Progressive frosted blur scrim below/around floating mobile TabBar */}
      <div
        aria-hidden="true"
        className="fixed bottom-0 left-0 right-0 h-[calc(5.25rem+env(safe-area-inset-bottom,0px))] mobile-bottom-nav-blur pointer-events-none z-[4990] md:hidden"
      />
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-3.5 sm:bottom-5 left-4 right-4 max-w-sm mx-auto md:hidden z-[5000] will-change-transform isolate pointer-events-none pb-[env(safe-area-inset-bottom)]"
      >
        {/* Floating Apple Glass Capsule */}
        <div
          className="relative flex justify-between items-center h-[58px] px-1.5 rounded-full bg-white/85 dark:bg-[#111113]/85 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.12)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.55)] pointer-events-auto select-none"
        >
          {tabs.map((tab) => {
            const isActive =
              activeTab === tab.href ||
              (tab.href !== '/feed' && activeTab.startsWith(tab.href + '/'));

            return (
              <Link
                key={tab.href}
                href={tab.href}
                prefetch={true}
                onClick={(e) => handleTabClick(e, tab.href)}
                aria-label={t.nav[tab.labelKey]}
                className="relative flex-1 flex justify-center items-center h-full group touch-manipulation z-10 cursor-pointer"
              >
                {/* Active Sliding Indicator with Apple Glass and Pink Border */}
                {isActive && (
                  <motion.div
                    layoutId="tabBarActivePill"
                    transition={{
                      type: 'spring',
                      stiffness: 420,
                      damping: 32,
                      mass: 0.8,
                    }}
                    className="absolute inset-1 rounded-full bg-[var(--brand-pink,#FF66C4)]/14 dark:bg-[var(--brand-pink,#FF66C4)]/22 border border-[var(--brand-pink,#FF66C4)]/35 shadow-[0_0_12px_rgba(255,102,196,0.22)]"
                  />
                )}

                <div className="relative flex flex-col items-center justify-center p-2 rounded-full">
                  {tab.isLogoMark ? (
                    // Center Klozet Brand Icon - klzt -> k -> klozet con rotación y zoom in / shrink
                    <div className="relative z-10 w-[48px] h-[28px] flex items-center justify-center">
                      <NavbarKlozetLogo isActive={isActive} />
                    </div>
                  ) : (
                    // Native Outlined Apple Contour Icons with Spring Pop
                    <motion.div
                      animate={isActive ? { scale: [1, 1.18, 1], y: -1 } : { scale: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: 'easeOut' }}
                      className={`relative z-10 transition-colors duration-150 ${
                        isActive
                          ? 'text-[var(--brand-pink,#FF66C4)]'
                          : 'text-zinc-500 dark:text-zinc-400 group-hover:text-black dark:group-hover:text-white'
                      }`}
                    >
                      {React.cloneElement(tab.icon as React.ReactElement<any>, {
                        strokeWidth: isActive ? 2.6 : 1.8,
                        fill: 'none',
                        className: 'w-[23px] h-[23px] transition-[stroke-width] duration-150',
                      })}

                      {/* Notification Dot with Spring Pop */}
                      <AnimatePresence>
                        {hasBadge(tab.labelKey) && (
                          <motion.span
                            initial={{ scale: 0 }}
                            animate={{ scale: [0, 1.3, 1] }}
                            exit={{ scale: 0 }}
                            transition={{ type: 'spring', stiffness: 550, damping: 20 }}
                            aria-hidden="true"
                            className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--brand-pink,#FF66C4)] ring-2 ring-white dark:ring-[#111113] shadow-[0_0_8px_rgba(255,102,196,0.55)] pointer-events-none"
                          />
                        )}
                      </AnimatePresence>
                    </motion.div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
