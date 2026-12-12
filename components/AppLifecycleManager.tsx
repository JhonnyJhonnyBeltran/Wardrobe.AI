'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { WifiOff } from 'lucide-react';
import { useUiStore } from '@/store/uiStore';
import { useUser } from '@/store/userStore';
import { forceUnlockBodyScroll } from '@/lib/hooks/useBodyScrollLock';
import { initNativeOAuthListener } from '@/lib/auth/nativeOAuth';
import { useRouter } from 'next/navigation';

/**
 * AppLifecycleManager - Centralized system for focus, visibility, and session health.
 * Ensures the app "wakes up" correctly after inactivity, similar to Top Apps like Instagram.
 */
export default function AppLifecycleManager() {
    const pathname = usePathname();
    const router = useRouter();
    const triggerRefetch = useUiStore((state) => state.triggerRefetch);
    const lastFocusTimestamp = useUiStore((state) => state.lastFocusTimestamp);
    const setLastFocusTimestamp = useUiStore((state) => state.setLastFocusTimestamp);
    const { refreshProfile, user } = useUser();
    
    // Safety ref to prevent double-firing in strict mode
    const isWakingRef = useRef(false);
    const [isOffline, setIsOffline] = useState(false);

    // Register Service Worker for offline static, image & page caching + track real connectivity
    useEffect(() => {
        if (typeof window === 'undefined') return;

        setIsOffline(!navigator.onLine);

        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js').catch(() => {});
        }

        const handleOffline = () => setIsOffline(true);
        const handleOnline = () => {
            setIsOffline(false);
            triggerRefetch();
            if (user) {
                refreshProfile().catch(() => {});
            }
        };

        window.addEventListener('offline', handleOffline);
        window.addEventListener('online', handleOnline);
        return () => {
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('online', handleOnline);
        };
    }, [triggerRefetch, refreshProfile, user]);

    // Global native deep link listener for OAuth return
    useEffect(() => {
        initNativeOAuthListener(
            () => {
                refreshProfile();
                router.push('/closet');
            },
            (err) => {
                console.warn('[Lifecycle] OAuth callback error:', err);
            }
        );
    }, [refreshProfile, router]);

    // Ensure scroll lock is safely reset on route transitions
    useEffect(() => {
        forceUnlockBodyScroll();
    }, [pathname]);

    useEffect(() => {
        const handleWakeUp = async () => {
            if (isWakingRef.current) return;
            
            // Modern apps only refetch if the user has been away for a meaningful time (e.g. 2 mins)
            const now = Date.now();
            const timeSinceLastFocus = now - lastFocusTimestamp;
            
            if (timeSinceLastFocus > 2 * 60 * 1000) {
                isWakingRef.current = true;
                
                try {
                    // 1. Trigger Silent Data Revalidation across all subscribed components
                    triggerRefetch();
                    
                    // 2. Proactively refresh auth session to prevent "Access Required" glitches
                    if (user) {
                        await refreshProfile();
                    }
                } catch {
                    // Silent wake-up recovery
                } finally {
                    isWakingRef.current = false;
                }
            }
            
            setLastFocusTimestamp(now);
        };

        const onFocus = () => {
            if (document.visibilityState === 'visible') {
                handleWakeUp();
            }
        };

        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                handleWakeUp();
            }
        };

        const onResourceError = (e: ErrorEvent) => {
            // Resource errors don't bubble, so we catch them in the capture phase
            const target = e.target as HTMLElement;
            if (target && (target.tagName === 'SCRIPT' || target.tagName === 'LINK')) {
                const src = (target as HTMLScriptElement).src || (target as HTMLLinkElement).href;
                if (src && src.includes('/_next/static/chunks/')) {
                    console.warn('[Lifecycle] Next.js chunk load error detected (404). Reloading page...', src);
                    const lastReload = sessionStorage.getItem('klozet_chunk_reload');
                    const now = Date.now();
                    if (!lastReload || now - parseInt(lastReload, 10) > 10000) {
                        sessionStorage.setItem('klozet_chunk_reload', now.toString());
                        window.location.reload();
                    }
                }
            }
        };

        const onUnhandledRejection = (e: PromiseRejectionEvent) => {
            const reason = (e.reason?.message || String(e.reason)).toLowerCase();
            if (reason.includes('chunkloaderror') || reason.includes('loading chunk') || reason.includes('failed to fetch dynamically imported module')) {
                console.warn('[Lifecycle] Dynamic import chunk error detected. Reloading page...');
                const lastReload = sessionStorage.getItem('klozet_chunk_reload');
                const now = Date.now();
                if (!lastReload || now - parseInt(lastReload, 10) > 10000) {
                    sessionStorage.setItem('klozet_chunk_reload', now.toString());
                    window.location.reload();
                }
            }
        };

        window.addEventListener('focus', onFocus);
        window.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('error', onResourceError, true);
        window.addEventListener('unhandledrejection', onUnhandledRejection);

        return () => {
            window.removeEventListener('focus', onFocus);
            window.removeEventListener('visibilitychange', onVisibilityChange);
            window.removeEventListener('error', onResourceError, true);
            window.removeEventListener('unhandledrejection', onUnhandledRejection);
        };
    }, [triggerRefetch, lastFocusTimestamp, setLastFocusTimestamp, refreshProfile, user]);

    if (!isOffline) return null;

    return (
        <div
            role="status"
            aria-live="polite"
            className="fixed top-[calc(env(safe-area-inset-top,0px)+10px)] left-1/2 -translate-x-1/2 z-[9990] flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-900/90 dark:bg-white/95 text-white dark:text-zinc-950 backdrop-blur-xl shadow-lg text-xs font-semibold pointer-events-none select-none"
        >
            <WifiOff className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
            <span>Sin conexión · Caché local</span>
        </div>
    );
}
