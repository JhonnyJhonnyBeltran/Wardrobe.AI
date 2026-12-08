'use client';

/**
 * TabBar - Floating Apple-Style Mobile Navigation
 * Barra de navegación móvil flotante estilo cápsula de vidrio Apple (.apple-glass-bar).
 * - Iconos Apple outline en reposo; al pasar a activo se rellenan suavemente en rosa de marca (#FF66C4).
 * - Brillo sutil de vidrio neutro deslizante entre pestañas (sin borde rosa ni burbuja).
 * - Física spring interrumpible + squash & stretch táctil (ux-motion) y soporte prefers-reduced-motion.
 * - Logo central interactivo con ciclo klzt -> k -> klozet cada 15s (NavbarKlozetLogo).
 */

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useUiStore } from '@/store/uiStore';
import { useRealtimeStore, selectUnreadCount } from '@/store/realtimeStore';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { triggerHaptic } from '@/lib/haptic';
import NavbarKlozetLogo from './NavbarKlozetLogo';
import { NavHomeIcon, NavSearchIcon, NavHeartIcon, NavProfileIcon } from './NavIcons';

interface TabItem {
  href: string;
  labelKey: 'home' | 'closet' | 'create' | 'social' | 'profile' | 'search' | 'notifications';
  renderIcon?: (active: boolean) => React.ReactNode;
  isLogoMark?: boolean;
}

export default function TabBar() {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState(pathname);
  const { isTabBarHidden: storeTabBarHidden } = useUiStore();
  const { t } = useTranslation();

  useEffect(() => {
    setActiveTab(pathname);
  }, [pathname]);

  const notificationUnreadCount = useRealtimeStore(selectUnreadCount);

  const tabs: TabItem[] = [
    { href: '/feed', labelKey: 'home', renderIcon: (active) => <NavHomeIcon active={active} /> },
    { href: '/search', labelKey: 'search', renderIcon: (active) => <NavSearchIcon active={active} /> },
    { href: '/closet', labelKey: 'closet', isLogoMark: true },
    { href: '/notifications', labelKey: 'notifications', renderIcon: (active) => <NavHeartIcon active={active} /> },
    { href: '/profile', labelKey: 'profile', renderIcon: (active) => <NavProfileIcon active={active} /> },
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
          className="relative flex justify-between items-center h-[58px] px-1.5 rounded-full bg-white/85 dark:bg-[#111113]/85 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.12)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.55)] overflow-hidden pointer-events-auto select-none"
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
                aria-current={isActive ? 'page' : undefined}
                className="relative flex-1 flex justify-center items-center h-full min-w-[44px] group touch-manipulation z-10 cursor-pointer"
              >
                {/* Subtle Neutral Liquid-Glass Sheen with Smooth Appear/Disappear (NO pink border, NO bubble ring) */}
                <AnimatePresence>
                  {isActive && (
                    <motion.div
                      key={`tab-glow-${tab.href}`}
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
                      className="pointer-events-none absolute inset-y-0.5 inset-x-0.5 rounded-full overflow-hidden"
                    >
                      {/* Soft radial luminous glass sheen (subtle frosted light, zero pink circle) */}
                      <div className="absolute inset-0 bg-[radial-gradient(ellipse_78%_76%_at_50%_42%,rgba(255,255,255,0.92)_0%,rgba(0,0,0,0.045)_52%,transparent_82%)] dark:bg-[radial-gradient(ellipse_78%_74%_at_50%_44%,rgba(255,255,255,0.20)_0%,rgba(255,255,255,0.06)_50%,transparent_80%)]" />
                      {/* Crisp specular top rim glint */}
                      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[58%] h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-white to-transparent dark:via-white/65" />
                      {/* Subtle neutral depth halo underneath the active icon */}
                      <div className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-[52%] h-[16px] rounded-full bg-black/[0.055] dark:bg-white/[0.12] blur-[8px]" />
                    </motion.div>
                  )}
                </AnimatePresence>

                <motion.div
                  whileTap={prefersReducedMotion ? undefined : { scaleX: 1.09, scaleY: 0.91 }}
                  transition={{ duration: 0.09, ease: [0.32, 0.72, 0, 1] }}
                  className="relative flex flex-col items-center justify-center p-2 rounded-full"
                >
                  {tab.isLogoMark ? (
                    // Center Klozet Brand Icon - klzt -> k -> klozet
                    <div className="relative z-10 w-[48px] h-[28px] flex items-center justify-center">
                      <NavbarKlozetLogo isActive={isActive} />
                    </div>
                  ) : (
                    // Apple Outline -> Filled Icons with Interruptible Spring Settle
                    <motion.div
                      animate={
                        prefersReducedMotion
                          ? { scale: 1, y: 0 }
                          : isActive
                            ? { scale: 1.06, y: -0.5 }
                            : { scale: 1, y: 0 }
                      }
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.1 }
                          : { type: 'spring', stiffness: 460, damping: 24, mass: 0.65 }
                      }
                      className={`relative z-10 transition-colors duration-150 ${
                        isActive
                          ? 'text-[var(--brand-pink,#FF66C4)]'
                          : 'text-zinc-500 dark:text-zinc-400 group-hover:text-black dark:group-hover:text-white'
                      }`}
                    >
                      {tab.renderIcon?.(isActive)}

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
                </motion.div>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
