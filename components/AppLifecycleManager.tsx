'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useUiStore } from '@/store/uiStore';
import { useUser } from '@/store/userStore';
import { useProfileStore } from '@/store/profileStore';
import { useRealtimeStore } from '@/store/realtimeStore';
import { supabase } from '@/lib/supabase/client';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { syncOfflineVaultSection } from '@/lib/offline/syncOfflineVault';
import { resolveToAbsoluteUrl } from '@/lib/widgets/syncWidget';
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
    const setIsOnline = useUiStore((state) => state.setIsOnline);
    const lastFocusTimestamp = useUiStore((state) => state.lastFocusTimestamp);
    const setLastFocusTimestamp = useUiStore((state) => state.setLastFocusTimestamp);
    const { refreshProfile, user } = useUser();
    
    // Safety ref to prevent double-firing in strict mode
    const isWakingRef = useRef(false);
    const wasOfflineRef = useRef(typeof navigator !== 'undefined' ? !navigator.onLine : false);

    // Register Service Worker for silent offline caching + silent revalidation when connection returns
    useEffect(() => {
        if (typeof window === 'undefined') return;

        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js').catch(() => {});
        }

        const handleOffline = () => {
            wasOfflineRef.current = true;
            setIsOnline(false);
        };

        const handleOnline = () => {
            wasOfflineRef.current = false;
            setIsOnline(true);
            try {
                useProfileStore.getState().invalidate();
            } catch {}
            supabase.auth.getSession().catch(() => {});
            triggerRefetch();
            if (user?.id) {
                refreshProfile().catch(() => {});
                try {
                    useRealtimeStore.getState().checkActivity(user.id);
                } catch {}
            }
        };

        setIsOnline(navigator.onLine);
        window.addEventListener('offline', handleOffline);
        window.addEventListener('online', handleOnline);

        // Block Safari/WKWebView page-level pinch-zoom (does not interfere with canvas touchstart/touchmove)
        const preventPageGestureZoom = (e: Event) => {
            e.preventDefault();
        };
        const resetStuckViewportZoom = () => {
            const vv = window.visualViewport;
            if (vv && vv.scale > 1.01) {
                try {
                    (document.activeElement as HTMLElement | null)?.blur?.();
                } catch {}
                const meta = document.querySelector('meta[name="viewport"]');
                if (meta) {
                    meta.setAttribute(
                        'content',
                        'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'
                    );
                }
                window.scrollTo(0, 0);
            }
        };
        const onVisibilityReset = () => {
            if (document.visibilityState === 'visible') {
                resetStuckViewportZoom();
            }
        };

        document.addEventListener('gesturestart', preventPageGestureZoom, { passive: false });
        document.addEventListener('gesturechange', preventPageGestureZoom, { passive: false });
        document.addEventListener('gestureend', preventPageGestureZoom, { passive: false });
        document.addEventListener('visibilitychange', onVisibilityReset);
        window.addEventListener('pageshow', resetStuckViewportZoom);
        window.addEventListener('focus', resetStuckViewportZoom);

        let capListener: { remove: () => Promise<void> } | null = null;
        if (Capacitor.isNativePlatform()) {
            CapacitorApp.addListener('appStateChange', ({ isActive }) => {
                if (isActive) {
                    resetStuckViewportZoom();
                }
                if (isActive && navigator.onLine && wasOfflineRef.current) {
                    handleOnline();
                } else if (isActive && !navigator.onLine) {
                    handleOffline();
                }
            }).then((handle) => {
                capListener = handle;
            }).catch(() => {});
        }

        return () => {
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('online', handleOnline);
            document.removeEventListener('gesturestart', preventPageGestureZoom);
            document.removeEventListener('gesturechange', preventPageGestureZoom);
            document.removeEventListener('gestureend', preventPageGestureZoom);
            document.removeEventListener('visibilitychange', onVisibilityReset);
            window.removeEventListener('pageshow', resetStuckViewportZoom);
            window.removeEventListener('focus', resetStuckViewportZoom);
            if (capListener) {
                capListener.remove().catch(() => {});
            }
        };
    }, [triggerRefetch, setIsOnline, refreshProfile, user]);

    // Global native deep link listener for OAuth return
    useEffect(() => {
        initNativeOAuthListener(
            async () => {
                try {
                    const { data: { session } } = await supabase.auth.getSession();
                    const uid = session?.user?.id;
                    if (uid) {
                        const { data: profile } = await (supabase as any)
                            .from('profiles')
                            .select('style_completed, username')
                            .eq('id', uid)
                            .maybeSingle();

                        const hasValidUsername = Boolean(
                            profile?.username && !String(profile.username).startsWith('user_')
                        );
                        await refreshProfile().catch(() => {});

                        if (!profile?.style_completed || !hasValidUsername) {
                            router.replace('/onboarding/preferences');
                            return;
                        }
                    } else {
                        await refreshProfile().catch(() => {});
                    }
                } catch {
                    await refreshProfile().catch(() => {});
                }
                router.replace('/closet');
            },
            (err) => {
                console.warn('[Lifecycle] OAuth callback error:', err);
                try {
                    window.dispatchEvent(new CustomEvent('klozet:oauth_error', { detail: err }));
                } catch {}
            }
        );
    }, [refreshProfile, router]);

    // Mirror current user profile to native Offline Vault for offline Profile tab
    useEffect(() => {
        if (!user?.id) return;
        const avatarUrl = resolveToAbsoluteUrl(user.avatar || (user as any).avatar_url) || '';
        syncOfflineVaultSection(
            'profile',
            {
                id: user.id,
                username: user.username || '',
                fullName: user.name || (user as any).full_name || user.username || 'Klozet',
                bio: user.bio || '',
                avatar: avatarUrl,
            },
            avatarUrl ? [avatarUrl] : []
        );
    }, [user]);

    // Ensure scroll lock is safely reset on route transitions
    useEffect(() => {
        forceUnlockBodyScroll();
    }, [pathname]);

    useEffect(() => {
        const handleWakeUp = async () => {
            if (isWakingRef.current) return;
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
                wasOfflineRef.current = true;
                setIsOnline(false);
                return;
            }
            
            const recoveredFromOffline = wasOfflineRef.current;
            const now = Date.now();
            const timeSinceLastFocus = now - lastFocusTimestamp;
            
            if (recoveredFromOffline || timeSinceLastFocus > 2 * 60 * 1000) {
                isWakingRef.current = true;
                wasOfflineRef.current = false;
                setIsOnline(true);
                
                try {
                    if (recoveredFromOffline) {
                        try { useProfileStore.getState().invalidate(); } catch {}
                    }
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
            // Never reload when offline — reloading drops WKWebView out of the live SPA
            if (typeof navigator !== 'undefined' && !navigator.onLine) return;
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
            // Never reload when offline — reloading drops WKWebView out of the live SPA
            if (typeof navigator !== 'undefined' && !navigator.onLine) return;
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

    return null;
}
