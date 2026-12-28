'use client';

/**
 * RootLayoutClient - Client-side providers and dynamic imports
 * Separated from root layout.tsx to allow ssr: false with dynamic imports
 */

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { UserProvider, ThemeProvider, useTheme } from "@/store";
import RealtimeProvider from "@/components/RealtimeProvider";
import RevenueCatProvider from "@/components/RevenueCatProvider";
import GlobalErrorBoundary from "@/components/GlobalErrorBoundary";
import { reportClientCrash } from "@/lib/telemetry/reportClientCrash";
import SmartModelPreloader from "@/components/SmartModelPreloader";
import LanguageDomTranslator from "@/components/LanguageDomTranslator";
import LaunchSplashOverlay from "@/components/LaunchSplashOverlay";

import { Toaster } from 'sonner';

// Dynamic imports for client-only overlays and telemetry - zero SSR hydration mismatch
const SystemModal = dynamic(() => import("@/components/SystemModal"), {
  ssr: false,
  loading: () => null,
});

const SocialListener = dynamic(() => import("@/components/SocialListener"), {
  ssr: false,
  loading: () => null,
});

const AppLifecycleManager = dynamic(() => import("@/components/AppLifecycleManager"), {
  ssr: false,
  loading: () => null,
});

const NotificationToastContainer = dynamic(
  () => import("@/components/NotificationToast").then(mod => ({ default: mod.NotificationToastContainer })),
  {
    ssr: false,
    loading: () => null,
  }
);

const CookiesBanner = dynamic(() => import("@/components/CookiesBanner"), {
  ssr: false,
  loading: () => null,
});

const Analytics = dynamic(
  () => import("@vercel/analytics/next").then(mod => ({ default: mod.Analytics })),
  { ssr: false, loading: () => null }
);

const SpeedInsights = dynamic(
  () => import("@vercel/speed-insights/next").then(mod => ({ default: mod.SpeedInsights })),
  { ssr: false, loading: () => null }
);

function ThemedToaster() {
  const { isDark } = useTheme();
  return (
    <Toaster 
      position="top-center" 
      theme={isDark ? 'dark' : 'light'} 
      expand={false}
      duration={2400}
      toastOptions={{
        style: {
          background: isDark ? '#18181c' : '#ffffff',
          color: isDark ? '#ffffff' : '#09090b',
          border: isDark ? '1px solid rgba(255,255,255,0.12)' : '1px solid rgba(0,0,0,0.08)',
          marginTop: 'max(0.75rem, env(safe-area-inset-top, 12px))',
        },
        className: 'font-sans font-medium shadow-xl rounded-full text-xs py-2.5 px-4',
      }}
    />
  );
}

interface RootLayoutClientProps {
  children: React.ReactNode;
}

export default function RootLayoutClient({ children }: RootLayoutClientProps) {
  useEffect(() => {
    // Intercept and silence third-party browser extension / performance observer errors (e.g. reportAllChanges / startTime)
    const handleError = (event: ErrorEvent) => {
      const msg = event?.message || '';
      if (
        msg.includes('removeChild') ||
        msg.includes("Cannot read properties of undefined (reading 'startTime')") ||
        msg.includes('reportAllChanges') ||
        msg.includes('ResizeObserver loop')
      ) {
        event.stopImmediatePropagation();
        event.preventDefault();
        return;
      }
      reportClientCrash('window.error', event.error || msg, {
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
      });
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      reportClientCrash('unhandledrejection', event.reason);
    };

    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);
  return (
    <GlobalErrorBoundary>
      <ThemeProvider>
        <UserProvider>
          <RevenueCatProvider>
            <RealtimeProvider>
              {/* Critical components */}
              <LaunchSplashOverlay />
              <LanguageDomTranslator />
              <SmartModelPreloader />
              <AppLifecycleManager />
              
              {/* Non-critical components - loaded dynamically */}
              <SocialListener />
              
              {/* Main content directly (layouts handled by Route Groups) */}
              {children}
              
              {/* UI overlays & telemetry - loaded client-side */}
              <NotificationToastContainer position="top-right" />
              <CookiesBanner />
              <ThemedToaster />
              <SystemModal />
              <Analytics />
              <SpeedInsights />
            </RealtimeProvider>
          </RevenueCatProvider>
        </UserProvider>
      </ThemeProvider>
    </GlobalErrorBoundary>
  );
}
