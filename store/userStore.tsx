'use client';

/**
 * User Store - State management for user subscription and profile
 */

import React, { createContext, useContext, useState, useEffect, ReactNode, useRef, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { UserProfile, SubscriptionTier, UserPreferences } from '@/types';
import { supabase } from '@/lib/supabase/client';
import { clearNativeOfflineVault } from '@/lib/offline/syncOfflineVault';
import { useModerationStore } from '@/store/moderationStore';
import { User as SupabaseUser, Session } from '@supabase/supabase-js';
import { useLanguageStore } from './languageStore';

interface UserState {
  user: UserProfile | null;
  preferences: UserPreferences;
  isLoading: boolean;
}

interface UserContextType extends UserState {
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  setPreferences: (preferences: UserPreferences) => void;
  isPremium: () => boolean;
  upgradeToPremiun: () => void;
  togglePremium: (enable?: boolean) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>({});
  
  const userIdRef = useRef<string | null>(null);
  // Track if we had a cached user on startup — prevents false redirects to /auth
  // when Supabase INITIAL_SESSION is slow or temporarily fails in production.
  const hadCachedUserRef = useRef(false);

  // Instant Hydration from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        useLanguageStore.getState().initLanguage();
        const cachedUser = localStorage.getItem('wardrobe_user_profile');
        if (cachedUser) {
          const parsed = JSON.parse(cachedUser);
          if (parsed.createdAt) parsed.createdAt = new Date(parsed.createdAt);
          const cachedIsPermanent = Boolean(
            parsed.isPermanentPremium ||
            parsed.subscriptionPlan === 'lifetime' ||
            parsed.subscriptionStatus === 'lifetime' ||
            String(parsed.username || '').toLowerCase().trim() === 'ethan' ||
            String(parsed.email || '').toLowerCase().trim() === 'klozet.enterprise@gmail.com'
          );
          if (cachedIsPermanent) {
            parsed.isPermanentPremium = true;
            parsed.subscriptionTier = SubscriptionTier.PREMIUM;
            parsed.subscriptionPlan = 'lifetime';
            parsed.subscriptionStatus = 'lifetime';
            parsed.subscriptionPeriodEnd = undefined;
            parsed.isWithinGracePeriod = false;
            parsed.graceDaysRemaining = 0;
          }
          setUser(parsed);
          userIdRef.current = parsed.id;
          hadCachedUserRef.current = true; // Mark that we had a cached session
          setIsLoading(false);
        }
      } catch {
        // Ignore corrupted cache
      }
    }
  }, []);

  // Sync user state to localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      if (user) {
        localStorage.setItem('wardrobe_user_profile', JSON.stringify(user));
      }
      // We removed the aggressive `else if (!isLoading)` cache clear here.
      // Cache is now ONLY cleared explicitly on SIGNED_OUT to preserve sessions.
    }
  }, [user, isLoading]);

  // Fetch full user profile from DB (no arbitrary timeouts)
  const fetchUserProfile = useCallback(async (authUser: SupabaseUser) => {
    // Never overwrite cached profile when offline
    if (typeof navigator !== 'undefined' && !navigator.onLine && userIdRef.current === authUser.id) {
      return;
    }
    try {
      // 1. Try to fetch from 'profiles' (Social/New table)
      const { data: profileResult, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();

      // If network/server error occurred while we already have a cached profile, keep cached state intact
      if (profileError && userIdRef.current === authUser.id) {
        return;
      }

      let profile = profileResult as any;

      // 2. Try to fetch from 'users' (Legacy table) if needed
      let legacyProfile = null;
      if (!profile) {
        const { data: lp, error: lpError } = await supabase
          .from('users')
          .select('*')
          .eq('id', authUser.id)
          .maybeSingle();
        if (lpError && userIdRef.current === authUser.id) {
          return;
        }
        legacyProfile = lp as any;
        
        // 2.5 Fallback by email for unlinked identities
        if (!legacyProfile && authUser.email) {
          const { data: emailLp } = await supabase
            .from('users')
            .select('*')
            .eq('email', authUser.email)
            .limit(1)
            .maybeSingle();
          legacyProfile = emailLp as any;
        }
      }

      // If both queries came back empty while offline, never clobber cached profile
      if (!profile && !legacyProfile && typeof navigator !== 'undefined' && !navigator.onLine) {
        return;
      }

      // 3. Construct user object
      const name = profile?.full_name || legacyProfile?.name || authUser.user_metadata?.name || authUser.email?.split('@')[0] || 'User';
      const avatar = profile?.avatar_url || legacyProfile?.avatar || undefined;
      const username = profile?.username;

      // Check permanent / lifetime premium (DB flag or Ethan's founder profile)
      const rawPlan = String(profile?.subscription_plan || legacyProfile?.subscription_plan || '').toLowerCase().trim();
      const rawStatus = String(profile?.subscription_status || legacyProfile?.subscription_status || '').toLowerCase().trim();
      const rawTier = String(profile?.subscription_tier || legacyProfile?.subscription_tier || '').toLowerCase().trim();
      const lowerUsername = String(username || '').toLowerCase().trim();
      const lowerEmail = String(authUser.email || '').toLowerCase().trim();
      const isPermanentPremium = Boolean(
        profile?.is_permanent_premium === true ||
        legacyProfile?.is_permanent_premium === true ||
        rawPlan === 'lifetime' ||
        rawPlan === 'permanent' ||
        rawStatus === 'lifetime' ||
        rawStatus === 'permanent' ||
        rawTier === 'lifetime' ||
        lowerUsername === 'ethan' ||
        lowerEmail === 'klozet.enterprise@gmail.com'
      );

      // Check grace period: 3 days past expiration for non-active statuses
      const GRACE_PERIOD_MS = 3 * 24 * 60 * 60 * 1000;
      const periodEndStr = isPermanentPremium ? null : (profile?.subscription_period_end || legacyProfile?.subscription_period_end);
      const periodEndMs = periodEndStr ? new Date(periodEndStr).getTime() : 0;
      const now = Date.now();
      const hasPeriodEnd = !isPermanentPremium && periodEndMs > 0;

      const isPastPeriodEnd = hasPeriodEnd && now > periodEndMs;
      const isPastGrace = hasPeriodEnd && now - periodEndMs > GRACE_PERIOD_MS;
      const isWithinGracePeriod = hasPeriodEnd && isPastPeriodEnd && !isPastGrace;
      const graceDaysRemaining = isWithinGracePeriod
        ? Math.max(1, Math.ceil((periodEndMs + GRACE_PERIOD_MS - now) / (24 * 60 * 60 * 1000)))
        : 0;

      const status = rawStatus;
      const isStatusExplicitlyInactive = !isPermanentPremium && (
        status === 'unpaid' ||
        status === 'incomplete_expired' ||
        status === 'expired' ||
        (status === 'canceled' && isPastGrace) ||
        (status === 'past_due' && isPastGrace) ||
        isPastGrace
      );

      const hasPremiumFlag = Boolean(
        isPermanentPremium ||
        profile?.is_premium ||
        legacyProfile?.is_premium ||
        profile?.subscription_tier === 'premium' ||
        legacyProfile?.subscription_tier === 'premium'
      );

      // Active if permanent OR has premium flag and is either in paid period or within 3-day grace period
      const isPremiumFromDb = isPermanentPremium || (hasPremiumFlag && !isStatusExplicitlyInactive && !isPastGrace);

      // If grace expired but profile in DB was still marked premium, demote automatically
      if (!isPermanentPremium && isPastGrace && (profile?.is_premium || legacyProfile?.is_premium)) {
        fetch('/api/subscriptions/sync', { method: 'POST' }).catch(() => {});
      }

      const subscriptionTier = isPremiumFromDb ? SubscriptionTier.PREMIUM : SubscriptionTier.FREE;

      // Style preferences & physical profile
      const styleSource = profile || legacyProfile || {};
      const physicalProfile = styleSource.notification_preferences?.physical_profile || {};
      const normalizedGender =
        styleSource.gender === 'women' ? 'woman' :
        styleSource.gender === 'men' ? 'man' :
        styleSource.gender === 'unisex' ? 'other' :
        (styleSource.gender || physicalProfile.gender);

      setUser((prev) => ({
        id: authUser.id,
        email: authUser.email || '',
        name: name,
        username: username,
        bio: profile?.bio,
        avatar: avatar,
        subscriptionTier: subscriptionTier,
        createdAt: new Date(authUser.created_at || Date.now()),

        // Morph/Color & Physical Profile ("Dinos cómo eres")
        morphology: styleSource.morphology || styleSource.body_shape || physicalProfile.body_type,
        bodyType: styleSource.body_shape || styleSource.morphology || physicalProfile.body_type,
        eyeColor: styleSource.eye_color || physicalProfile.eye_color,
        hairColor: styleSource.hair_color || physicalProfile.hair_color,
        colorimetry: styleSource.colorimetry,

        // Style Profile
        age: styleSource.age ?? physicalProfile.age,
        ageRange: styleSource.age_range,
        gender: normalizedGender,
        height: styleSource.height ?? physicalProfile.height,
        heightRange: styleSource.height_range,
        preferredStyles: styleSource.preferred_styles,
        usesAccessories: styleSource.uses_accessories,
        accessoriesStyle: styleSource.accessories_style || (styleSource.uses_accessories ? 'minimalista' : undefined),
        visualStylePreferences: styleSource.visual_style_preferences,
        styleCompleted: styleSource.style_completed || false,
        isPrivate: styleSource.is_private || false,
        notificationSettings: {
          popupToasts: true,
          push: true,
          follows: true,
          followers: true,
          likes: true,
          comments: true,
          messages: true,
          reminders: true,
          email: false,
          ...(styleSource.notification_preferences || styleSource.notification_settings || {})
        },
        kloeTrialMessagesUsed: styleSource.kloe_trial_messages_used ?? styleSource.notification_preferences?.kloe_trial_messages_used ?? 0,
        language: styleSource.language || styleSource.notification_preferences?.language || undefined,
        subscriptionPlan: isPermanentPremium ? 'lifetime' : (styleSource.subscription_plan || 'none'),
        subscriptionStatus: isPermanentPremium ? 'lifetime' : (isWithinGracePeriod ? 'grace_period' : (styleSource.subscription_status || 'inactive')),
        subscriptionPeriodEnd: isPermanentPremium ? undefined : (styleSource.subscription_period_end || undefined),
        isPermanentPremium,
        stripeCustomerId: styleSource.stripe_customer_id || undefined,
        isWithinGracePeriod: isPermanentPremium ? false : isWithinGracePeriod,
        graceDaysRemaining: isPermanentPremium ? 0 : graceDaysRemaining,
      }));

      // Synchronize Language from localStorage manual choice first, then profile, then Google OAuth locale
      if (typeof window !== 'undefined') {
        const localManual = localStorage.getItem('klozet_language_manual') === 'true';
        const localLang = localStorage.getItem('klozet_language');
        const userLang = styleSource.language || styleSource.notification_preferences?.language;
        const googleLocale = authUser.user_metadata?.locale || authUser.user_metadata?.preferred_locale;

        if (localManual && localLang) {
          useLanguageStore.getState().initLanguage();
          if (userLang !== localLang) {
            useLanguageStore.getState().setLanguage(localLang as any, authUser.id);
          }
        } else if (userLang) {
          useLanguageStore.getState().setLanguage(userLang, authUser.id);
        } else if (googleLocale) {
          useLanguageStore.getState().detectAndSetFromGoogle(googleLocale, authUser.id);
        } else {
          useLanguageStore.getState().initLanguage();
        }
      }

      // Synchronize Cookie Consent to guarantee single-prompt experience
      if (typeof window !== 'undefined') {
        try {
          const dbConsent = styleSource.notification_preferences?.cookie_consent || styleSource.notification_settings?.cookie_consent;
          const localConsent = localStorage.getItem('klozet_cookie_consent_v1');

          if (dbConsent) {
            // DB already has consent -> persist locally so banner never shows
            localStorage.setItem('klozet_cookie_consent_v1', JSON.stringify(dbConsent));
          } else if (localConsent && profile && 'notification_preferences' in profile) {
            // Local consent exists and DB column exists -> backfill to DB safely
            const parsedLocal = JSON.parse(localConsent);
            const currentPrefs = styleSource.notification_preferences || {};
            supabase
              .from('profiles')
              .update({
                notification_preferences: {
                  ...currentPrefs,
                  cookie_consent: parsedLocal,
                }
              } as any)
              .eq('id', authUser.id)
              .then(() => {});
          }
        } catch (e) {
          console.warn('[UserStore] Cookie consent sync error:', e);
        }
      }
    } catch (error) {
      console.error('[UserStore] Error fetching extended user profile from DB:', error);
      // We do not set user to null here. The optimistic user remains.
    }
  }, []);

  const handleSession = useCallback(async (session: Session | null, event: string) => {
    if (session?.user) {
      const isNewUser = session.user.id !== userIdRef.current;
      userIdRef.current = session.user.id;

      // Only fetch heavy DB profile on initial load or sign in
      const needsProfileFetch = isNewUser || event === 'INITIAL_SESSION' || event === 'SIGNED_IN';
      
      // Only show loading spinner if we don't already have user data (truly new user).
      // This prevents the app from showing a spinner during SPA navigation
      // or when the token refreshes silently in the background.
      if (needsProfileFetch && isNewUser && !hadCachedUserRef.current) {
        setIsLoading(true);
      }

      // Optimistic Hydration: Immediately set user basic info to unblock UI
      setUser((prev) => {
        if (prev && prev.id === session.user.id) return prev; // Keep existing data if just refreshing
        return {
          id: session.user.id,
          email: session.user.email || '',
          name: session.user.user_metadata?.name || session.user.email?.split('@')[0] || 'User',
          username: undefined,
          avatar: undefined,
          subscriptionTier: SubscriptionTier.FREE,
          createdAt: new Date(session.user.created_at || Date.now()),
          styleCompleted: undefined,
          isPrivate: false,
          notificationSettings: {
            popupToasts: true,
            push: true,
            follows: true,
            followers: true,
            likes: true,
            comments: true,
            messages: true,
            reminders: true,
            email: false,
          },
        };
      });

      useModerationStore.getState().hydrateModeration(session.user.id);
      if (needsProfileFetch) {
        await fetchUserProfile(session.user);
      }

      setIsLoading(false);
    } else {
      // If there is no session (whether SIGNED_OUT, INITIAL_SESSION, or failed TOKEN_REFRESHED)
      // we must ensure the app doesn't get stuck loading forever.
      setIsLoading(false);
      
      // If we got SIGNED_OUT or USER_DELETED, clear state completely.
      // NEVER wipe the user on INITIAL_SESSION if there is a cached profile in localStorage,
      // as Supabase in iOS WKWebView takes a moment to hydrate the session.
      if (event === 'SIGNED_OUT' || event === 'USER_DELETED') {
        const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
        const isExplicitSignOut =
          typeof sessionStorage !== 'undefined' &&
          sessionStorage.getItem('klozet_explicit_signout') === '1';
        if (event === 'SIGNED_OUT' && isOffline && !isExplicitSignOut) {
          // Ignore transient GoTrue refresh failures triggered while offline
          return;
        }
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem('klozet_explicit_signout');
        }
        userIdRef.current = null;
        setUser(null);
        setPreferences({});
        useModerationStore.getState().resetModeration();
        if (typeof window !== 'undefined') localStorage.removeItem('wardrobe_user_profile');
        clearNativeOfflineVault().catch(() => {});
        // On explicit sign-out, caller redirects straight to /auth?mode=login without flashing /closet
        if (!isExplicitSignOut) {
          router.refresh();
        }
      } else if (event === 'INITIAL_SESSION' && !session) {
        if (!hadCachedUserRef.current) {
          userIdRef.current = null;
          setUser(null);
          if (typeof window !== 'undefined') localStorage.removeItem('wardrobe_user_profile');
          const publicRoutes = ['/login', '/', '/terms', '/privacy', '/cookies', '/about', '/contact', '/contacto', '/trends', '/auth'];
          const isPublicRoute = publicRoutes.some(p => window.location.pathname === p || window.location.pathname.startsWith(p));
          if (!isPublicRoute) {
            router.push('/auth');
          }
        } else {
          // Re-verify session in background without dropping user state
          supabase.auth.getSession().then(({ data: { session: asyncSession } }: any) => {
            if (asyncSession?.user) {
              handleSession(asyncSession, 'TOKEN_REFRESHED');
            }
          }).catch(() => {});
        }
      }
    }
  }, [fetchUserProfile, router]);

  useEffect(() => {
    let isMounted = true;

    // Supabase native auth listener.
    // Defer async DB/auth calls with setTimeout(0) so GoTrue releases its internal
    // Web Lock before fetchUserProfile runs (prevents lock re-entrancy deadlocks on WKWebView).
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event: string, session: Session | null) => {
      if (!isMounted) return;
      setTimeout(() => {
        if (isMounted) handleSession(session, event);
      }, 0);
    });

    // Fallback: Just in case INITIAL_SESSION fails to fire due to a bug in Supabase client
    const fallbackTimer = setTimeout(() => {
      if (isMounted) {
        setIsLoading(false);
      }
    }, 5000);

    return () => {
      isMounted = false;
      subscription.unsubscribe();
      clearTimeout(fallbackTimer);
    };
  }, [handleSession]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const storedPreferences = localStorage.getItem('wardrobe_preferences');
      if (storedPreferences) {
        setPreferences(JSON.parse(storedPreferences));
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('wardrobe_preferences', JSON.stringify(preferences));
    }
  }, [preferences]);

  const refreshProfile = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      // Use cached session first (avoids blocking GoTrue network lock on every focus/online event)
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        await fetchUserProfile(session.user);
      }
    } catch {
      // Preserve cached profile on transient network errors
    }
  }, [fetchUserProfile]);

  const isPremium = useCallback(() => {
    if (!user) return false;
    return user.subscriptionTier === SubscriptionTier.PREMIUM;
  }, [user]);

  const upgradeToPremiun = useCallback(() => {
    // Subscription status is strictly verified by Stripe/RevenueCat backend
    refreshProfile().catch(() => {});
  }, [refreshProfile]);

  const togglePremium = useCallback(async (_enable?: boolean) => {
    // Security: users cannot self-assign premium status from client
    await refreshProfile().catch(() => {});
  }, [refreshProfile]);

  const value = useMemo(() => ({
    user,
    setUser,
    preferences,
    setPreferences,
    isLoading,
    isPremium,
    upgradeToPremiun,
    togglePremium,
    refreshProfile
  }), [user, preferences, isLoading, isPremium, upgradeToPremiun, togglePremium, refreshProfile]);

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser() {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}
