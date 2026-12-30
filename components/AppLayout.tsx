'use client';

/**
 * AppLayout - Responsive layout with TabBar and Sidebar
 */

import React, { ReactNode, useEffect, useState } from 'react';
import TabBar from './TabBar';
import Sidebar from './Sidebar';
import AuthGuard from './AuthGuard';
import FloatingCreateButton from './FloatingCreateButton';
import SaveModal from './SaveModal';
import GuidedTourModal from './GuidedTour/GuidedTourModal';
import PremiumModal from './PremiumModal';
import StreakCelebrationOverlay from './StreakCelebrationOverlay';
import { OnboardingCompleteModal } from './OnboardingCompleteModal';
import { useUiStore } from '@/store/uiStore';
import { haptics, getLastHapticTimestamp } from '@/lib/haptic';
import { UploadCloud, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Capacitor } from '@capacitor/core';

let lastHandledWidgetLaunchUrl: string | null = null;

interface AppLayoutProps {
  children: ReactNode;
}

export default function AppLayout({ children }: AppLayoutProps) {
  const router = useRouter();
  const { pendingUploadItem, clearPendingUploadItem, isAddItemModalOpen, showModal, saveToast, hideSaveToast, isSelectionMode } = useUiStore();

  // Native iOS/Android deep-link handler (e.g. tapping the iOS Widget: klozet://closet?tab=calendar&day=today)
  useEffect(() => {
    if (typeof window === 'undefined' || !Capacitor.isNativePlatform()) return;

    let removeListener: (() => void) | undefined;
    let cancelled = false;

    const handleDeepLinkUrl = (rawUrl?: string | null) => {
      if (!rawUrl || !rawUrl.toLowerCase().startsWith('klozet://')) return;
      try {
        const normalized = rawUrl.replace(/^klozet:\/\//i, 'https://klozet.es/');
        const parsed = new URL(normalized);
        const targetPath = `${parsed.pathname}${parsed.search}${parsed.hash}` || '/closet';

        if (
          parsed.pathname.startsWith('/closet') &&
          parsed.searchParams.get('tab') === 'calendar' &&
          parsed.searchParams.get('day') === 'today'
        ) {
          try {
            sessionStorage.setItem('klozet_open_calendar_today', '1');
          } catch {}
          window.dispatchEvent(new CustomEvent('klozet:open_calendar_today'));
        }

        router.push(targetPath);
      } catch (err) {
        console.warn('[AppLayout] Deep link parse error:', err);
      }
    };

    (async () => {
      try {
        const { App } = await import('@capacitor/app');
        if (cancelled) return;

        // 1. Cold-launch check (app opened directly by tapping the widget)
        const launch = await App.getLaunchUrl();
        if (!cancelled && launch?.url && launch.url !== lastHandledWidgetLaunchUrl) {
          if (launch.url.toLowerCase().startsWith('klozet://')) {
            lastHandledWidgetLaunchUrl = launch.url;
            handleDeepLinkUrl(launch.url);
          }
        }

        // 2. Warm-launch listener (app resumed from background by tapping the widget)
        const listener = await App.addListener('appUrlOpen', (event) => {
          handleDeepLinkUrl(event?.url);
        });
        if (cancelled) {
          listener.remove();
        } else {
          removeListener = () => listener.remove();
        }
      } catch (err) {
        console.warn('[AppLayout] Failed to init native deep link listener:', err);
      }
    })();

    return () => {
      cancelled = true;
      removeListener?.();
    };
  }, [router]);

  // Global automatic Taptic Engine haptics for every interactive button/switch/tab across the entire app
  // (deduplicated against explicit semantic haptics like success/warning/error/tap via getLastHapticTimestamp)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const interactive = target.closest(
        'button:not([disabled]), [role="switch"]:not([aria-disabled="true"]), [role="tab"]:not([aria-disabled="true"])'
      ) as HTMLElement | null;
      if (!interactive) return;
      if (interactive.dataset.noHaptic === 'true') return;
      if (Date.now() - getLastHapticTimestamp() < 120) return;

      const cls = typeof interactive.className === 'string' ? interactive.className : '';
      if (cls.includes('bg-[#FF3B30]') || cls.includes('bg-red-500') || cls.includes('bg-red-600')) {
        haptics.warning();
      } else {
        haptics.selection();
      }
    };
    document.addEventListener('click', onGlobalClick, false);
    return () => document.removeEventListener('click', onGlobalClick, false);
  }, []);

  useEffect(() => {
    if (saveToast) {
      const timer = setTimeout(() => {
        hideSaveToast();
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [saveToast, hideSaveToast]);

  const [showCancelPendingConfirm, setShowCancelPendingConfirm] = useState(false);

  const handleCancelPending = (e: React.MouseEvent) => {
    e.preventDefault(); // Prevent Link navigation
    e.stopPropagation();
    setShowCancelPendingConfirm(true);
  };

  const pathname = usePathname();
  const { isTabBarHidden: storeTabBarHidden } = useUiStore();
  
  const hideTabBar =
    storeTabBarHidden ||
    pathname === '/create' ||
    pathname === '/premium' ||
    pathname.startsWith('/closet/kloe') ||
    pathname.startsWith('/closet/klosy') ||
    pathname === '/closy' ||
    pathname.startsWith('/profile/settings');

  return (
    <div className="flex min-h-[100dvh] bg-[var(--background)]">
      {/* Desktop Sidebar */}
      <Sidebar />

      {/* Main Content */}
      <main className={`flex-1 min-w-0 relative overflow-x-hidden ${hideTabBar ? 'pb-0' : 'pb-28 md:pb-0'}`}>
        <AuthGuard>
          {children}
        </AuthGuard>
      </main>

      {/* Mobile TabBar */}
      <TabBar />

      {/* Floating Create Button (Desktop + Mobile /feed) */}
      <FloatingCreateButton />

      {/* Floating Pending Upload Bubble — anchored left of the floating + FAB so it NEVER covers + in /feed or /closet */}
      <AnimatePresence>
        {pendingUploadItem && !isAddItemModalOpen && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            style={{
              bottom: isSelectionMode
                ? 'calc(var(--tabbar-height) + env(safe-area-inset-bottom, 0px) + 128px)'
                : 'calc(var(--tabbar-height) + env(safe-area-inset-bottom, 0px) + 22px)'
            }}
            className="fixed left-3 right-[78px] md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-full md:max-w-lg bg-[var(--card-bg)]/95 backdrop-blur-2xl border border-[var(--border-color)] rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.18)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.5)] p-2 sm:p-3 flex items-center justify-between gap-2 sm:gap-3 z-[4990] transition-[bottom] duration-300"
          >
            <Link
              href="/closet?action=new-item"
              className="flex items-center gap-3 min-w-0 flex-1 hover:opacity-85 transition-opacity"
            >
              {(() => {
                const displayImg = pendingUploadItem.processedImage || 
                  pendingUploadItem.image || 
                  pendingUploadItem.originalImage || 
                  (pendingUploadItem.batchItems?.[0]?.image || pendingUploadItem.batchItems?.[0]?.originalImage);

                if (displayImg) {
                  return (
                    <div className="w-12 h-12 rounded-xl bg-[var(--background-secondary)] border border-[var(--border-color)] overflow-hidden flex-shrink-0 flex items-center justify-center p-0.5">
                      <img
                        src={displayImg}
                        alt={pendingUploadItem.formData?.name || pendingUploadItem.name || 'Prenda'}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  );
                }
                return (
                  <div className="w-12 h-12 rounded-xl bg-[var(--brand-pink)]/10 text-[var(--brand-pink)] flex items-center justify-center flex-shrink-0">
                    <UploadCloud className="w-6 h-6 animate-pulse" />
                  </div>
                );
              })()}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--brand-pink)] animate-ping" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-pink)]">
                    Subida pendiente
                  </span>
                </div>
                {(() => {
                  const rawName = (pendingUploadItem.name || pendingUploadItem.formData?.name || '').trim();
                  const cleanName = /^subida m[úu]ltiple/i.test(rawName) ? '' : rawName;
                  if (!cleanName) return null;
                  return (
                    <p className="text-sm font-semibold text-[var(--foreground)] truncate mt-0.5">
                      {cleanName}
                    </p>
                  );
                })()}
              </div>
            </Link>

            <div className="flex items-center gap-2 flex-shrink-0">
              <Link
                href="/closet?action=new-item"
                className="px-3.5 py-2 bg-[var(--brand-pink)] hover:bg-[var(--brand-pink)]/90 active:scale-95 text-white text-xs font-bold rounded-xl transition-all shadow-sm flex items-center gap-1.5"
              >
                <span>Continuar</span>
              </Link>
              <button
                onClick={handleCancelPending}
                className="p-2 rounded-xl text-[var(--foreground-secondary)] hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 active:scale-90 transition-all"
                title="Descartar subida pendiente"
                aria-label="Descartar subida pendiente"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm Cancel Pending Upload Modal */}
      <AnimatePresence>
        {showCancelPendingConfirm && (
          <div className="fixed inset-0 z-[10005] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setShowCancelPendingConfirm(false)}
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="relative w-full max-w-sm bg-[var(--card-bg)] rounded-3xl p-6 border border-[var(--border-color)] shadow-2xl z-10 text-center space-y-4"
            >
              <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center mx-auto">
                <X className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-base font-bold text-[var(--foreground)]">
                  ¿Estás seguro de que deseas cancelar la subida?
                </h4>
                <p className="text-xs text-[var(--foreground-secondary)] mt-1.5 leading-relaxed">
                  Se descartarán las fotos y los datos de la subida pendiente.
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCancelPendingConfirm(false)}
                  className="w-full py-3 rounded-xl bg-[var(--background-secondary)] hover:bg-[var(--border-color)] text-[var(--foreground)] font-semibold text-xs transition-colors cursor-pointer shadow-sm"
                >
                  Seguir subiendo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCancelPendingConfirm(false);
                    clearPendingUploadItem();
                  }}
                  className="w-full py-2.5 rounded-xl text-red-500 hover:bg-red-500/10 font-semibold text-xs transition-colors cursor-pointer"
                >
                  Cancelar subida
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Global Modals */}
      <SaveModal />
      <PremiumModal />
      <StreakCelebrationOverlay />
      <OnboardingCompleteModal />

      {/* Global Save Toast */}
      <AnimatePresence>
        {saveToast && (
          <motion.div
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 50, opacity: 0 }}
            style={{
              bottom: isSelectionMode ? 'calc(var(--tabbar-height) + 84px)' : 'calc(var(--tabbar-height) + 16px)'
            }}
            className="fixed left-0 right-0 mx-auto md:left-[72px] w-max bg-[var(--background)] border border-[var(--border-color)] rounded-full shadow-lg flex items-center justify-center gap-3 px-6 py-3 z-[4995] transition-[bottom] duration-300"
          >
            <span className="text-[var(--foreground)] font-medium text-sm">{saveToast.message}</span>
            {saveToast.actionLabel && (
              <button
                onClick={() => {
                  saveToast.onAction?.();
                  hideSaveToast();
                }}
                className="text-[var(--brand-pink)] font-bold text-sm tracking-wide hover:text-pink-400 transition-colors"
              >
                {saveToast.actionLabel}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
