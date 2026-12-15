'use client';

/**
 * AppLayout - Responsive layout with TabBar and Sidebar
 */

import React, { ReactNode, useEffect } from 'react';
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

  useEffect(() => {
    if (saveToast) {
      const timer = setTimeout(() => {
        hideSaveToast();
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [saveToast, hideSaveToast]);

  const handleCancelPending = (e: React.MouseEvent) => {
    e.preventDefault(); // Prevent Link navigation
    e.stopPropagation();
    clearPendingUploadItem();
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

      {/* Floating Pending Upload Bubble — hidden while AddItemModal is open, lifted cleanly above navbar */}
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
                : 'calc(var(--tabbar-height) + env(safe-area-inset-bottom, 0px) + 34px)'
            }}
            className="fixed left-1/2 -translate-x-1/2 w-[92vw] max-w-md sm:max-w-lg bg-[var(--card-bg)]/95 backdrop-blur-2xl border border-[var(--border-color)] rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.18)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.5)] p-2.5 sm:p-3 flex items-center justify-between gap-3 z-[4990] transition-[bottom] duration-300"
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
