'use client';

/**
 * Settings Page - Configuración completa en una sola página
 * Todas las opciones expandidas sin navegación
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { useUser } from '@/store/userStore';
import { useAuth } from '@/lib/hooks/useAuth';
import { supabase } from '@/lib/supabase/client';
import { clearNativeOfflineVault } from '@/lib/offline/syncOfflineVault';
import { useTourStore } from '@/store/tourStore';
import { useModerationStore } from '@/store/moderationStore';
import { restoreKlozetPurchases, getRevenueCatManagementUrl } from '@/lib/revenuecat/client';
import Avatar from '@/components/Avatar';
import { Card, Button } from '@/components';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTheme } from '@/store/themeStore';
import { useLanguageStore, SUPPORTED_LANGUAGES } from '@/store/languageStore';
import { useTranslation } from '@/lib/i18n';
import {
    ChevronLeft,
    Moon,
    Sun,
    Globe,
    Bell,
    Key,
    Shield,
    Smartphone,
    LogOut,
    Trash2,
    Edit,
    ChevronRight,
    HelpCircle,
    LayoutGrid,
    Crown,
    Ban,
    RotateCcw,
    Calendar,
    ExternalLink,
    X,
    Loader2,
    Eye,
    EyeOff,
    Lock,
    MapPin,
    Infinity as InfinityIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { resetRevenueCatUser } from '@/lib/revenuecat/client';
import FeedbackModal from '@/components/FeedbackModal';
import LegalModal, { type LegalDocumentType } from '@/components/LegalModal';
import {
    getGpsSettings,
    saveGpsSettings,
    requestDeviceGpsPermission,
    type GpsLocationSettings,
} from '@/lib/location/locationSettings';
import { useNotificationSettingsStore } from '@/store/notificationSettingsStore';
import { useSearchStore } from '@/store/searchStore';
import { useRealtimeStore } from '@/store/realtimeStore';
import { useUiStore } from '@/store/uiStore';

export default function SettingsPage() {
    const { user, setUser, isPremium, refreshProfile } = useUser();
    const { signOut } = useAuth();
    const router = useRouter();
    const { theme, themePreference, setTheme } = useTheme();
    const { openPremiumModal } = useUiStore();
    const isPermanentPro = Boolean(
        user?.isPermanentPremium ||
        user?.subscriptionPlan === 'lifetime' ||
        user?.subscriptionStatus === 'lifetime' ||
        user?.username?.toLowerCase().trim() === 'ethan' ||
        user?.email?.toLowerCase().trim() === 'klozet.enterprise@gmail.com'
    );
    const isPro = isPremium() || isPermanentPro;
    const { language, setLanguage } = useLanguageStore();
    const { t, tr, localeTag } = useTranslation();
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [restoringPurchases, setRestoringPurchases] = useState(false);
    const blockedUsers = useModerationStore((s) => s.blockedUsers);
    const unblockUser = useModerationStore((s) => s.unblockUser);

    const handleRestorePurchases = async () => {
        if (restoringPurchases) return;
        setRestoringPurchases(true);
        try {
            const restored = await restoreKlozetPurchases(user?.id);
            if (restored) {
                await refreshProfile();
                toast.success(tr('¡Suscripción Klozet Pro restaurada!'));
            } else {
                toast.info(tr('No encontramos compras activas asociadas a tu cuenta.'));
            }
        } catch (err: any) {
            toast.error(err?.message || tr('No se pudieron restaurar las compras.'));
        } finally {
            setRestoringPurchases(false);
        }
    };
    const [showFeedbackModal, setShowFeedbackModal] = useState(false);
    const [showCancelModal, setShowCancelModal] = useState(false);
    const [legalModal, setLegalModal] = useState<LegalDocumentType>(null);
    const [gpsSettings, setGpsSettings] = useState<GpsLocationSettings>(() => getGpsSettings());
    const [isNativeMobile, setIsNativeMobile] = useState(false);

    useEffect(() => {
        try {
            setIsNativeMobile(Capacitor.isNativePlatform());
        } catch {
            setIsNativeMobile(false);
        }
    }, []);
    const [isOpeningPortal, setIsOpeningPortal] = useState(false);
    const [deleteInput, setDeleteInput] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [styleNames, setStyleNames] = useState<Record<string, string>>({});

    const handleOpenStripePortal = async () => {
        setIsOpeningPortal(true);
        try {
            // 1. Prefer RevenueCat Web Billing management portal
            const rcUrl = await getRevenueCatManagementUrl(user?.id);
            if (rcUrl) {
                window.location.href = rcUrl;
                return;
            }
            // 2. Fallback for legacy direct Stripe subscriptions
            const res = await fetch('/api/stripe/portal', { method: 'POST' });
            const data = await res.json();
            if (data.url) {
                window.location.href = data.url;
            } else {
                toast.info(data.error || 'No hay portal de suscripción web activo para esta cuenta');
            }
        } catch (err) {
            toast.error('Error al abrir el portal de suscripción');
        } finally {
            setIsOpeningPortal(false);
        }
    };

    const formatNextPaymentDate = () => {
        if (!isPro) return null;
        if (user?.subscriptionPeriodEnd) {
            try {
                const date = new Date(user.subscriptionPeriodEnd);
                if (!isNaN(date.getTime())) {
                    return date.toLocaleDateString(localeTag, { day: 'numeric', month: 'long', year: 'numeric' });
                }
            } catch {}
        }
        const base = user?.createdAt ? new Date(user.createdAt) : new Date();
        const nextYear = new Date(base.getTime() + 365 * 24 * 60 * 60 * 1000);
        return nextYear.toLocaleDateString(localeTag, { day: 'numeric', month: 'long', year: 'numeric' });
    };
    
    // Privacy and notification states
    const [isPrivate, setIsPrivate] = useState(user?.isPrivate || false);
    const { settings: notifSettings, updateSetting: updateNotifSetting, loadFromDatabase: loadNotifFromDb } = useNotificationSettingsStore();
    
    // Password state
    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [newPassword, setNewPassword] = useState('');
    const [showOldPassword, setShowOldPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

    useEffect(() => {
        const fetchStyles = async () => {
            const map: Record<string, string> = {
                'casual': 'Casual',
                'street': 'Streetwear',
                'elegant': 'Elegante',
                'boho': 'Boho Chic',
                'minimal': 'Minimalista',
                'vintage': 'Vintage',
                'sporty': 'Deportivo'
            };

            try {
                const { data, error } = await supabase
                    .from('style_options')
                    .select('id, slug, name');
                
                if (data && !error) {
                    data.forEach((style: {id: string; slug?: string; name: string}) => {
                        if (style.id) map[style.id] = style.name;
                        if (style.slug) map[style.slug] = style.name;
                    });
                }
            } catch (err) {
                console.error('Error fetching style names:', err);
            }
            setStyleNames(map);
        };
        if (user) {
            fetchStyles();
            setIsPrivate(user.isPrivate || false);
            if (user.id) {
                loadNotifFromDb(user.id);
            }
            const dbGps = (user.notificationSettings as any)?.gps_location_settings;
            if (dbGps && typeof dbGps.gpsEnabled === 'boolean') {
                setGpsSettings({
                    gpsEnabled: dbGps.gpsEnabled,
                    autoWeatherSync: typeof dbGps.autoWeatherSync === 'boolean' ? dbGps.autoWeatherSync : true,
                });
            }
        }
    }, [user, loadNotifFromDb]);

    const handleToggleGpsEnabled = async () => {
        const nextEnabled = !gpsSettings.gpsEnabled;
        const next: GpsLocationSettings = {
            gpsEnabled: nextEnabled,
            autoWeatherSync: nextEnabled ? gpsSettings.autoWeatherSync : false,
        };
        setGpsSettings(next);
        await saveGpsSettings(next, user?.id);
        if (nextEnabled) {
            const res = await requestDeviceGpsPermission();
            if (!res.ok) {
                toast.info(tr('Activa el permiso de ubicación en los ajustes de tu dispositivo.'));
            }
        }
    };

    const handleToggleAutoWeatherSync = async () => {
        const nextAuto = !gpsSettings.autoWeatherSync;
        const next: GpsLocationSettings = {
            gpsEnabled: nextAuto ? true : gpsSettings.gpsEnabled,
            autoWeatherSync: nextAuto,
        };
        setGpsSettings(next);
        await saveGpsSettings(next, user?.id);
        if (nextAuto) {
            await requestDeviceGpsPermission();
        }
    };

    const handleLogout = async () => {
        if (typeof window !== 'undefined') {
            try {
                // Preserve cookie consent so web users are not re-prompted after sign-out
                const cookieConsent = localStorage.getItem('klozet_cookie_consent_v1');
                localStorage.clear();
                sessionStorage.clear();
                if (cookieConsent) {
                    localStorage.setItem('klozet_cookie_consent_v1', cookieConsent);
                }
                sessionStorage.setItem('klozet_explicit_signout', '1');
            } catch {}
        }
        try {
            await Promise.race([
                Promise.allSettled([
                    clearNativeOfflineVault(),
                    signOut(),
                ]),
                new Promise((resolve) => setTimeout(resolve, 400)),
            ]);
        } catch {}
        window.location.replace('/auth?mode=login');
    };

    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [passwordSuccess, setPasswordSuccess] = useState(false);

    const handleDeleteAccount = async () => {
        if (!['confirmar', 'confirm', 'confirmer', 'bestätigen', 'conferma'].includes(deleteInput.trim().toLowerCase())) return;
        setIsDeleting(true);
        setDeleteError(null);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) throw new Error('No se pudo verificar la sesión.');

            const res = await fetch('/api/user/delete', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${session.access_token}`
                },
                body: JSON.stringify({ userId: user?.id })
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || 'Error al eliminar la cuenta');
            }

            // 1. Instant local auth cookie/session wipe first (zero network wait)
            await supabase.auth.signOut({ scope: 'local' }).catch(() => {});

            // 2. Reset all client Zustand stores
            try {
                useSearchStore.getState().resetSearch();
                useRealtimeStore.getState().reset();
                useTourStore.getState().clearTourForLogout();
            } catch (e) {
                console.warn('Error resetting client stores:', e);
            }

            setUser(null);

            // 3. Fire native vault wipe & RevenueCat reset with tight 350ms cap
            await Promise.race([
                Promise.allSettled([
                    clearNativeOfflineVault(),
                    resetRevenueCatUser(),
                    signOut(),
                ]),
                new Promise((resolve) => setTimeout(resolve, 350)),
            ]).catch(() => {});

            // 4. Wipe storage & expire all auth cookies LAST so no store listener re-writes stale keys
            if (typeof window !== 'undefined') {
                try {
                    localStorage.clear();
                    sessionStorage.clear();
                    sessionStorage.setItem('klozet_explicit_signout', '1');
                    document.cookie.split(';').forEach((c) => {
                        const name = c.split('=')[0]?.trim();
                        if (name && (name.startsWith('wardrobe-auth') || name.startsWith('sb-'))) {
                            document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax`;
                        }
                    });
                } catch (e) {
                    console.warn('Error clearing storage/cookies:', e);
                }
            }

            window.location.replace('/auth?mode=login');
        } catch (error: any) {
            console.error('Error deleting account:', error);
            setDeleteError(error?.message || 'Hubo un error al eliminar tu cuenta.');
        } finally {
            setIsDeleting(false);
        }
    };

    const [oldPassword, setOldPassword] = useState('');

    const handleUpdatePassword = async () => {
        setPasswordError(null);
        setPasswordSuccess(false);
        if (!oldPassword) {
            setPasswordError(tr('Por favor, introduce tu contraseña actual'));
            return;
        }
        if (!newPassword || newPassword.length < 6) {
            setPasswordError(tr('La nueva contraseña debe tener al menos 6 caracteres'));
            return;
        }
        setIsUpdatingPassword(true);
        try {
            if (!user?.email) throw new Error('No se encontró el email del usuario');
            const { error: signInError } = await supabase.auth.signInWithPassword({
                email: user.email,
                password: oldPassword
            });
            
            if (signInError) {
                throw new Error(tr('La contraseña actual es incorrecta'));
            }

            const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
            if (updateError) throw updateError;
            
            setPasswordSuccess(true);
            setTimeout(() => {
                setShowPasswordModal(false);
                setNewPassword('');
                setOldPassword('');
                setPasswordSuccess(false);
            }, 1200);
        } catch (error: any) {
            console.error('Error updating password:', error);
            setPasswordError(error.message || tr('Error al actualizar la contraseña'));
        } finally {
            setIsUpdatingPassword(false);
        }
    };

    const togglePrivacy = async () => {
        const newVal = !isPrivate;
        setIsPrivate(newVal);
        try {
            await supabase.from('profiles').update({ is_private: newVal }).eq('id', user?.id);
        } catch (err) {
            console.error(err);
            setIsPrivate(!newVal);
        }
    };

    if (!user) return null;

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                staggerChildren: 0.08,
                delayChildren: 0.1
            }
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: {
            opacity: 1,
            y: 0,
            transition: {
                duration: 0.5,
                ease: [0.4, 0, 0.2, 1] as [number, number, number, number]
            }
        }
    };

    return (
        <div className="min-h-screen bg-[var(--background)] pb-24 md:pb-8">
            {/* Mobile Top Header */}
            <header className="sticky top-0 z-30 min-h-14 apple-glass-bar px-4 flex items-center justify-between pt-safe md:hidden">
                <Link
                    href="/profile"
                    className="touch-target-44 flex items-center justify-center -ml-2 text-[var(--foreground)] hover:text-[var(--brand-pink)] transition-colors"
                    aria-label={tr('Volver')}
                >
                    <ChevronLeft className="w-6 h-6" />
                </Link>
                <h1 className="text-lg font-bold tracking-tight text-[var(--foreground)] absolute left-1/2 -translate-x-1/2 select-none">
                    {tr('Configuración')}
                </h1>
                <div className="w-10" />
            </header>

            <motion.div
                className="max-w-4xl mx-auto px-4 py-4 md:py-8"
                variants={containerVariants}
                initial="hidden"
                animate="visible"
            >
                {/* Desktop Top Header */}
                <motion.div variants={itemVariants} className="hidden md:flex items-center justify-between mb-8 pb-4 border-b border-[var(--border-color)] relative">
                    <Link
                        href="/profile"
                        className="p-2 -ml-2 rounded-full text-[var(--foreground-secondary)] hover:text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition-colors cursor-pointer"
                        aria-label={tr('Volver al perfil')}
                        title={tr('Volver al perfil')}
                    >
                        <ChevronLeft className="w-6 h-6" />
                    </Link>
                    <h1 className="text-xl font-bold tracking-tight text-[var(--foreground)] absolute left-1/2 -translate-x-1/2 select-none">
                        {tr('Configuración')}
                    </h1>
                    <div className="w-10" />
                </motion.div>

                {/* CONFIGURACIÓN - Contexto §4F: Datos personales (Avatar, Nombre, Bio, Usuario) */}
                <motion.div variants={itemVariants} className="mb-6">

                    {/* Suscripción Klozet Pro */}
                    <Card className="p-5 mb-4 overflow-hidden border border-[var(--border-color)]">
                        <div className="flex items-center justify-between gap-4">
                            {/* Kloe Mascot Icon + PRO underneath */}
                            <div className="flex flex-col items-center justify-center shrink-0 w-12">
                                <div className="w-11 h-11 relative flex items-center justify-center">
                                    <img
                                        src="/kloe-blink-open.png"
                                        alt="Kloe"
                                        className="w-11 h-11 object-contain select-none drop-shadow-sm"
                                    />
                                </div>
                                <span className="text-[10px] font-black tracking-widest text-[var(--brand-pink)] uppercase mt-0.5 leading-none select-none">
                                    PRO
                                </span>
                            </div>

                            {/* Info */}
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-base text-[var(--foreground)] tracking-tight">
                                        {isPro ? 'Klozet Pro' : tr('Klozet Estándar')}
                                    </span>
                                    {isPro && !user?.isWithinGracePeriod && (
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                            {isPermanentPro ? tr('Permanente') : tr('Activo')}
                                        </span>
                                    )}
                                    {user?.isWithinGracePeriod && (
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">
                                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                                            {tr(`Periodo de gracia (${user.graceDaysRemaining ?? 1}d)`)}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-[var(--foreground-secondary)] mt-0.5 leading-relaxed">
                                    {isPro 
                                        ? tr('Consultas ilimitadas con Kloe, análisis de fotos y calendario completo')
                                        : tr('Desbloquea estilista Kloe ilimitada, fotos y calendario')}
                                </p>
                            </div>

                            {/* Right action */}
                            {!isPro && (
                                <button
                                    onClick={() => openPremiumModal('yearly')}
                                    className="px-4 py-2 rounded-full kz-pink-surface border border-white/25 text-white text-xs font-bold shrink-0 hover:scale-[1.03] active:scale-[0.97] transition-all cursor-pointer shadow-sm"
                                >
                                    {tr('Mejorar')}
                                </button>
                            )}
                        </div>

                        {/* Alerta de Periodo de Gracia */}
                        {user?.isWithinGracePeriod && (
                            <div className="mt-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs">
                                <span className="text-amber-700 dark:text-amber-300">
                                    ⚠️ Tu renovación no pudo procesarse. Tienes <strong>{user.graceDaysRemaining} día{user.graceDaysRemaining === 1 ? '' : 's'}</strong> de gracia para actualizar tu tarjeta antes de que se desactive Klozet Pro.
                                </span>
                                <button
                                    type="button"
                                    onClick={handleOpenStripePortal}
                                    className="px-3.5 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] shrink-0 cursor-pointer shadow-sm self-start sm:self-auto"
                                >
                                    {tr('Actualizar tarjeta')}
                                </button>
                            </div>
                        )}

                        {/* Debajo del banner de Klozet Pro: Estado permanente o fecha del siguiente pago */}
                        {isPro && isPermanentPro && (
                            <div className="mt-4 pt-3.5 border-t border-[var(--border-color)]/70 flex items-center gap-2 text-xs text-[var(--foreground-secondary)]">
                                <InfinityIcon className="w-4 h-4 text-[var(--brand-pink)] shrink-0" />
                                <span className="font-semibold text-[var(--foreground)]">{tr('Suscripción permanente')}</span>
                                <span className="text-[var(--foreground-tertiary)]">{tr('· Sin cobros ni renovaciones')}</span>
                            </div>
                        )}
                        {isPro && !isPermanentPro && (
                            <div className="mt-4 pt-3.5 border-t border-[var(--border-color)]/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                                <div className="flex items-center gap-2 text-xs text-[var(--foreground-secondary)]">
                                    <Calendar className="w-3.5 h-3.5 text-[var(--brand-pink)] shrink-0" />
                                    <span className="text-[var(--foreground-tertiary)]">{tr('Próximo cobro:')}</span>
                                    <span className="font-semibold text-[var(--foreground)]">
                                        {formatNextPaymentDate()}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowCancelModal(true)}
                                    className="text-xs font-medium text-[var(--foreground-tertiary)] hover:text-red-500 transition-colors text-left sm:text-right cursor-pointer underline underline-offset-2"
                                >
                                    {tr('Gestionar o cancelar suscripción')}
                                </button>
                            </div>
                        )}

                        {/* Restore Purchases (Apple Guideline 3.1.1) */}
                        {!isPermanentPro && (
                            <div className="mt-3 pt-3 border-t border-[var(--border-color)]/60 flex justify-end">
                                <button
                                    type="button"
                                    onClick={handleRestorePurchases}
                                    disabled={restoringPurchases}
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground-secondary)] hover:text-[var(--brand-pink)] transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <RotateCcw className={`w-3.5 h-3.5 ${restoringPurchases ? 'animate-spin' : ''}`} />
                                    <span>{restoringPurchases ? tr('Restaurando...') : tr('Restaurar compras')}</span>
                                </button>
                            </div>
                        )}
                    </Card>

                    <Link href="/profile/settings/personal">
                        <Card className="p-5 mb-4 cursor-pointer transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-[var(--brand-pink)]/10 flex items-center justify-center">
                                    <Edit className="w-5 h-5 text-[var(--brand-pink)]" />
                                </div>
                                <div className="flex-1">
                                    <div className="font-medium text-[var(--foreground)]">{tr('Datos personales y cómo eres')}</div>
                                    <div className="text-xs text-[var(--foreground-tertiary)]">{tr('Avatar, nombre, bio, altura, tipo de cuerpo, ojos y pelo')}</div>
                                </div>
                                <ChevronLeft className="w-5 h-5 text-[var(--foreground-tertiary)] rotate-180" />
                            </div>
                        </Card>
                    </Link>

                    {/* Ajustes generales */}
                    <Card className="p-5 mb-4">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-xl bg-[var(--brand-pink)]/10 flex items-center justify-center">
                                {theme === 'dark' ? (
                                    <Moon className="w-5 h-5 text-[var(--brand-pink)]" />
                                ) : (
                                    <Sun className="w-5 h-5 text-[var(--brand-pink)]" />
                                )}
                            </div>
                            <div>
                                <div className="font-medium text-[var(--foreground)]">{t.profile.generalSettings}</div>
                                <div className="text-xs text-[var(--foreground-tertiary)]">{t.profile.generalSettingsDesc}</div>
                            </div>
                        </div>

                        <div className="space-y-4 mb-4">
                            <div>
                                <div className="text-sm font-medium text-[var(--foreground)] mb-2">{t.profile.theme}</div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setTheme('auto')}
                                        className={`flex-1 px-3 py-3 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-1.5 ${themePreference === 'auto'
                                            ? 'bg-[var(--brand-pink)] text-white'
                                            : 'bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:bg-[var(--background-tertiary)]'
                                            }`}
                                    >
                                        <Smartphone className="w-4 h-4" />
                                        Auto
                                    </button>
                                    <button
                                        onClick={() => setTheme('light')}
                                        className={`flex-1 px-3 py-3 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-1.5 ${themePreference === 'light'
                                            ? 'bg-[var(--brand-pink)] text-white'
                                            : 'bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:bg-[var(--background-tertiary)]'
                                            }`}
                                    >
                                        <Sun className="w-4 h-4" />
                                        {t.profile.light}
                                    </button>
                                    <button
                                        onClick={() => setTheme('dark')}
                                        className={`flex-1 px-3 py-3 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-1.5 ${themePreference === 'dark'
                                            ? 'bg-[var(--brand-pink)] text-white'
                                            : 'bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:bg-[var(--background-tertiary)]'
                                            }`}
                                    >
                                        <Moon className="w-4 h-4" />
                                        {t.profile.dark}
                                    </button>
                                </div>
                            </div>

                            <div>
                                <div className="text-sm font-medium text-[var(--foreground)] mb-2.5 flex items-center gap-2">
                                    <Globe className="w-4 h-4 text-[var(--brand-pink)]" />
                                    {t.profile.language}
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                    {SUPPORTED_LANGUAGES.map((lang) => {
                                        const isSelected = language === lang.code;
                                        return (
                                            <button
                                                key={lang.code}
                                                type="button"
                                                onClick={() => {
                                                    setLanguage(lang.code, user?.id);
                                                    toast.success(`${lang.flag} ${lang.nativeName}`);
                                                }}
                                                className={`min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-medium transition-all flex items-center justify-between gap-2 border cursor-pointer active:scale-[0.98] ${isSelected
                                                    ? 'bg-[var(--brand-pink)] text-white border-[var(--brand-pink)] shadow-md shadow-[var(--brand-pink)]/20'
                                                    : 'bg-[var(--background-secondary)] text-[var(--foreground)] border-[var(--border-color)] hover:bg-[var(--background-tertiary)]'
                                                    }`}
                                            >
                                                <span className="flex items-center gap-2">
                                                    <span className="text-base" role="img" aria-label={lang.name}>{lang.flag}</span>
                                                    <span>{lang.nativeName}</span>
                                                </span>
                                                {isSelected && (
                                                    <span className="w-2 h-2 rounded-full bg-white shadow-xs shrink-0" />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </Card>

                    {/* Notificaciones */}
                    <Card className="p-5 mb-4">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-[var(--brand-pink)]/10 flex items-center justify-center">
                                    <Bell className="w-5 h-5 text-[var(--brand-pink)]" />
                                </div>
                                <div>
                                    <div className="font-medium text-[var(--foreground)]">{t.profile.notifications}</div>
                                    <div className="text-xs text-[var(--foreground-tertiary)]">
                                        {t.profile.notificationsDesc}
                                    </div>
                                </div>
                            </div>
                            <Link
                                href="/profile/settings/notifications"
                                className="text-xs font-semibold text-[var(--brand-pink)] hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                {tr('Ver todas')}
                                <ChevronLeft className="w-4 h-4 rotate-180" />
                            </Link>
                        </div>
                        <div className="space-y-3">
                            <label className="flex items-center justify-between p-3 rounded-xl bg-[var(--background-secondary)] cursor-pointer">
                                <span className="text-sm text-[var(--foreground)]">{t.profile.newFollowers}</span>
                                <div
                                    className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors ${notifSettings.follows ? 'bg-[var(--brand-pink)]' : 'bg-gray-300 dark:bg-gray-700'}`}
                                    onClick={() => updateNotifSetting('follows', !notifSettings.follows, user?.id)}
                                >
                                    <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${notifSettings.follows ? 'translate-x-6' : 'translate-x-0'}`} />
                                </div>
                            </label>
                            <label className="flex items-center justify-between p-3 rounded-xl bg-[var(--background-secondary)] cursor-pointer">
                                <span className="text-sm text-[var(--foreground)]">{t.profile.likesOnPosts}</span>
                                <div
                                    className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors ${notifSettings.likes ? 'bg-[var(--brand-pink)]' : 'bg-gray-300 dark:bg-gray-700'}`}
                                    onClick={() => updateNotifSetting('likes', !notifSettings.likes, user?.id)}
                                >
                                    <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${notifSettings.likes ? 'translate-x-6' : 'translate-x-0'}`} />
                                </div>
                            </label>
                            <label className="flex items-center justify-between p-3 rounded-xl bg-[var(--background-secondary)] cursor-pointer">
                                <span className="text-sm text-[var(--foreground)]">{t.profile.comments}</span>
                                <div
                                    className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors ${notifSettings.comments ? 'bg-[var(--brand-pink)]' : 'bg-gray-300 dark:bg-gray-700'}`}
                                    onClick={() => updateNotifSetting('comments', !notifSettings.comments, user?.id)}
                                >
                                    <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${notifSettings.comments ? 'translate-x-6' : 'translate-x-0'}`} />
                                </div>
                            </label>
                        </div>
                    </Card>

                    {/* Ubicación (GPS) */}
                    <Card className="p-5 mb-4">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-xl bg-[var(--brand-pink)]/10 flex items-center justify-center shrink-0">
                                <MapPin className="w-5 h-5 text-[var(--brand-pink)]" />
                            </div>
                            <div>
                                <div className="font-medium text-[var(--foreground)]">{tr('Ubicación GPS')}</div>
                                <div className="text-xs text-[var(--foreground-tertiary)]">
                                    {tr('Localización del móvil para clima y sugerencias')}
                                </div>
                            </div>
                        </div>
                        <div className="space-y-3">
                            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--background-secondary)] cursor-pointer">
                                <div className="min-w-0">
                                    <div className="text-sm text-[var(--foreground)]">{tr('Ubicación GPS del móvil')}</div>
                                    <div className="text-[11px] text-[var(--foreground-tertiary)]">
                                        {tr('Detecta tu ciudad automáticamente')}
                                    </div>
                                </div>
                                <div
                                    role="switch"
                                    aria-checked={gpsSettings.gpsEnabled}
                                    className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors shrink-0 ${gpsSettings.gpsEnabled ? 'bg-[var(--brand-pink)]' : 'bg-gray-300 dark:bg-gray-700'}`}
                                    onClick={handleToggleGpsEnabled}
                                >
                                    <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${gpsSettings.gpsEnabled ? 'translate-x-6' : 'translate-x-0'}`} />
                                </div>
                            </label>
                            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--background-secondary)] cursor-pointer">
                                <div className="min-w-0">
                                    <div className="text-sm text-[var(--foreground)]">{tr('Clima automático en calendario y widget')}</div>
                                    <div className="text-[11px] text-[var(--foreground-tertiary)]">
                                        {tr('Actualiza la temperatura según donde estés')}
                                    </div>
                                </div>
                                <div
                                    role="switch"
                                    aria-checked={gpsSettings.autoWeatherSync}
                                    className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors shrink-0 ${gpsSettings.autoWeatherSync ? 'bg-[var(--brand-pink)]' : 'bg-gray-300 dark:bg-gray-700'}`}
                                    onClick={handleToggleAutoWeatherSync}
                                >
                                    <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${gpsSettings.autoWeatherSync ? 'translate-x-6' : 'translate-x-0'}`} />
                                </div>
                            </label>
                        </div>
                    </Card>

                    {/* Seguridad */}
                    {/* Seguridad / Contraseña */}
                    <Card 
                        onClick={() => setShowPasswordModal(true)}
                        className="p-5 mb-4 cursor-pointer hover:border-[var(--brand-pink)]/40 transition-all group"
                    >
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3.5">
                                <div className="w-10 h-10 rounded-2xl bg-[var(--brand-pink)]/10 text-[var(--brand-pink)] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                    <Key className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="font-semibold text-sm text-[var(--foreground)]">{t.profile.security}</div>
                                    <div className="text-xs text-[var(--foreground-tertiary)]">
                                        {tr('Cambiar contraseña de acceso')}
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-[var(--brand-pink)] hidden sm:inline">{tr('Modificar')}</span>
                                <ChevronRight className="w-4 h-4 text-[var(--foreground-tertiary)] group-hover:text-[var(--brand-pink)] transition-colors" />
                            </div>
                        </div>
                    </Card>

                    {/* Privacidad */}
                    <Card className="p-5">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-xl bg-[var(--brand-pink)]/10 flex items-center justify-center">
                                <Shield className="w-5 h-5 text-[var(--brand-pink)]" />
                            </div>
                            <div>
                                <div className="font-medium text-[var(--foreground)]">{t.profile.privacy}</div>
                                <div className="text-xs text-[var(--foreground-tertiary)]">{t.profile.privacyDesc}</div>
                            </div>
                        </div>
                        <div className="space-y-3">
                            <label className="flex items-center justify-between p-3 rounded-xl bg-[var(--background-secondary)] cursor-pointer">
                                <span className="text-sm text-[var(--foreground)]">{t.profile.privateProfile}</span>
                                <div className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors ${isPrivate ? 'bg-[var(--brand-pink)]' : 'bg-gray-300 dark:bg-gray-700'}`} onClick={togglePrivacy}>
                                    <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${isPrivate ? 'translate-x-6' : 'translate-x-0'}`} />
                                </div>
                            </label>
                        </div>
                    </Card>
                </motion.div>

                {/* USUARIOS BLOQUEADOS */}
                <motion.div variants={itemVariants} className="mb-6">
                    <h2 className="text-sm font-semibold text-[var(--foreground-secondary)] uppercase tracking-wider mb-4">
                        {tr('Usuarios bloqueados')}
                    </h2>
                    <Card className="overflow-hidden">
                        {blockedUsers.length === 0 ? (
                            <div className="p-5 flex items-center gap-3 text-[var(--foreground-tertiary)]">
                                <div className="w-10 h-10 rounded-xl bg-[var(--background-secondary)] flex items-center justify-center shrink-0">
                                    <Ban className="w-4 h-4" />
                                </div>
                                <p className="text-sm">{tr('No tienes usuarios bloqueados.')}</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-[var(--border-color)]">
                                {blockedUsers.map((blocked) => (
                                    <div key={blocked.id} className="flex items-center justify-between gap-3 p-4">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <Avatar src={blocked.avatar || null} alt={blocked.username} size="sm" />
                                            <div className="min-w-0">
                                                <div className="text-sm font-semibold text-[var(--foreground)] truncate">
                                                    @{blocked.username}
                                                </div>
                                                {blocked.name && blocked.name !== blocked.username && (
                                                    <div className="text-xs text-[var(--foreground-tertiary)] truncate">
                                                        {blocked.name}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                await unblockUser(blocked.id);
                                                toast.success(tr('Usuario desbloqueado'));
                                            }}
                                            className="px-3.5 py-1.5 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--brand-pink)] hover:text-white border border-[var(--border-color)] text-xs font-semibold text-[var(--foreground)] transition-colors cursor-pointer shrink-0 active:scale-95"
                                        >
                                            {tr('Desbloquear')}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </Card>
                </motion.div>

                {/* TU ESTILO */}
                <motion.div variants={itemVariants} className="mb-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                        <h2 className="text-sm font-semibold text-[var(--foreground-secondary)] uppercase tracking-wider">
                            {tr('Tu Estilo')}
                        </h2>
                        <Link
                            href="/onboarding/preferences?from=settings&step=styles"
                            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--brand-pink)] text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                        >
                            <Edit className="w-3.5 h-3.5" />
                            <span>{tr('Editar estilo')}</span>
                        </Link>
                    </div>
                    <Card className="p-5">
                        <div className="space-y-4">
                            <div>
                                <div className="text-xs text-[var(--foreground-tertiary)] mb-1">
                                    {t.profile.accessories}
                                </div>
                                <div className="font-medium text-sm text-[var(--foreground)]">
                                    {user.accessoriesStyle === 'minimalista' ? tr('Minimalista') :
                                     user.accessoriesStyle === 'clasico' ? tr('Clásico / Elegante') :
                                     user.accessoriesStyle === 'llamativo' ? tr('Statement / Llamativo') :
                                     user.accessoriesStyle === 'urbano' ? tr('Urbano / Streetwear') :
                                     user.accessoriesStyle === 'ninguno' ? tr('Sin accesorios') :
                                     user.usesAccessories ? tr('Minimalista') : tr('Sin accesorios')}
                                </div>
                            </div>

                            {user.preferredStyles && user.preferredStyles.length > 0 ? (
                                <div>
                                    <div className="text-xs text-[var(--foreground-tertiary)] mb-2">
                                        {t.profile.preferredStyles}
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {user.preferredStyles.map((style, idx) => (
                                            <span
                                                key={idx}
                                                className="px-3 py-1.5 rounded-full bg-[var(--brand-pink)]/10 text-[var(--brand-pink)] text-xs font-medium"
                                            >
                                                {tr(styleNames[style] || style)}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-xs text-[var(--foreground-tertiary)]">
                                    {tr('Todavía no has elegido tus estilos preferidos. Pulsa Editar estilo para definirlos.')}
                                </p>
                            )}
                        </div>
                    </Card>
                </motion.div>

                {/* SOPORTE Y REPORTES */}
                <motion.div variants={itemVariants} className="mb-6">
                    <h2 className="text-sm font-semibold text-[var(--foreground-secondary)] uppercase tracking-wider mb-4">
                        {tr('Soporte y Ayuda')}
                    </h2>
                    <Card className="overflow-hidden divide-y divide-[var(--border-color)]">
                        <button
                            type="button"
                            onClick={() => setShowFeedbackModal(true)}
                            className="w-full flex items-center gap-4 p-4 cursor-pointer hover:bg-[var(--background-secondary)] transition-colors text-left"
                        >
                            <div className="w-10 h-10 rounded-xl bg-[var(--brand-pink)]/10 flex items-center justify-center shrink-0">
                                <HelpCircle className="w-5 h-5 text-[var(--brand-pink)]" />
                            </div>
                            <div className="flex-1">
                                <div className="font-medium text-[var(--foreground)]">{tr('Reportar un problema o sugerencia')}</div>
                                <div className="text-xs text-[var(--foreground-tertiary)]">
                                    {tr('Envía comentarios o avisa de cualquier fallo directamente al equipo')}
                                </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[var(--foreground-tertiary)] shrink-0" />
                        </button>
                    </Card>
                </motion.div>

                {/* CUENTA */}
                <motion.div variants={itemVariants} className="mb-6">
                    <h2 className="text-sm font-semibold text-[var(--foreground-secondary)] uppercase tracking-wider mb-4">
                        {t.profile.account}
                    </h2>
                    <Card className="overflow-hidden">
                        <button
                            onClick={handleLogout}
                            className="w-full flex items-center gap-4 p-4 border-b border-[var(--border-color)] cursor-pointer hover:bg-red-500/5 transition-colors"
                        >
                            <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center">
                                <LogOut className="w-5 h-5 text-red-500" />
                            </div>
                            <span className="font-medium text-red-500 flex-1 text-left">{t.profile.logout}</span>
                        </button>

                        <button
                            onClick={() => setShowDeleteConfirm(true)}
                            className="w-full flex items-center gap-4 p-4 cursor-pointer hover:bg-red-500/5 transition-colors"
                        >
                            <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center">
                                <Trash2 className="w-5 h-5 text-red-500" />
                            </div>
                            <div className="flex-1 text-left">
                                <div className="font-medium text-red-500">{t.profile.deleteAccount}</div>
                                <div className="text-xs text-[var(--foreground-tertiary)]">
                                    {t.profile.deleteAccountDesc}
                                </div>
                            </div>
                        </button>
                    </Card>
                </motion.div>

                {/* Password Modal */}
                {/* Modal: Cambiar Contraseña */}
                <AnimatePresence>
                    {showPasswordModal && (
                        <div className="fixed inset-0 z-[6100] flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="absolute inset-0"
                                onClick={() => {
                                    setShowPasswordModal(false);
                                    setPasswordError(null);
                                    setPasswordSuccess(false);
                                }}
                            />
                            <motion.div
                                initial={{ scale: 0.95, opacity: 0, y: 15 }}
                                animate={{ scale: 1, opacity: 1, y: 0 }}
                                exit={{ scale: 0.95, opacity: 0, y: 15 }}
                                transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                                className="relative bg-[var(--card-bg)] rounded-3xl p-6 sm:p-7 max-w-md w-full border border-[var(--border-color)] shadow-2xl max-h-[90dvh] overflow-y-auto no-scrollbar z-10"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <div className="flex items-center justify-between pb-4 border-b border-[var(--border-color)]/60 mb-5">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-2xl bg-[var(--brand-pink)]/10 text-[var(--brand-pink)] flex items-center justify-center font-bold">
                                            <Key className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h3 className="text-base font-bold text-[var(--foreground)] tracking-tight">
                                                {tr('Cambiar Contraseña')}
                                            </h3>
                                            <p className="text-xs text-[var(--foreground-tertiary)]">
                                                {tr('Seguridad de tu cuenta')}
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => {
                                            setShowPasswordModal(false);
                                            setPasswordError(null);
                                            setPasswordSuccess(false);
                                        }}
                                        className="w-8 h-8 rounded-full bg-[var(--background-secondary)] text-[var(--foreground-tertiary)] hover:text-[var(--foreground)] flex items-center justify-center transition-colors cursor-pointer"
                                        aria-label="Cerrar"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>

                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-[var(--foreground-secondary)] uppercase tracking-wider mb-2">
                                            {tr('Contraseña actual')}
                                        </label>
                                        <div className="relative">
                                            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--foreground-tertiary)] pointer-events-none" />
                                            <input 
                                                type={showOldPassword ? 'text' : 'password'}
                                                value={oldPassword}
                                                onChange={(e) => setOldPassword(e.target.value)}
                                                placeholder={tr('Introduce tu contraseña actual')} 
                                                className="w-full bg-[var(--background-secondary)] text-[var(--foreground)] pl-10 pr-11 py-3 rounded-2xl border border-[var(--border-color)] focus:border-[var(--brand-pink)] focus:ring-1 focus:ring-[var(--brand-pink)] outline-none text-sm transition-all placeholder:text-[var(--foreground-tertiary)]"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowOldPassword(!showOldPassword)}
                                                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--foreground-tertiary)] hover:text-[var(--foreground)] cursor-pointer"
                                            >
                                                {showOldPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                            </button>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold text-[var(--foreground-secondary)] uppercase tracking-wider mb-2">
                                            {tr('Nueva contraseña')}
                                        </label>
                                        <div className="relative">
                                            <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--foreground-tertiary)] pointer-events-none" />
                                            <input 
                                                type={showNewPassword ? 'text' : 'password'}
                                                value={newPassword}
                                                onChange={(e) => setNewPassword(e.target.value)}
                                                placeholder={tr('Mínimo 6 caracteres')} 
                                                className="w-full bg-[var(--background-secondary)] text-[var(--foreground)] pl-10 pr-11 py-3 rounded-2xl border border-[var(--border-color)] focus:border-[var(--brand-pink)] focus:ring-1 focus:ring-[var(--brand-pink)] outline-none text-sm transition-all placeholder:text-[var(--foreground-tertiary)]"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowNewPassword(!showNewPassword)}
                                                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--foreground-tertiary)] hover:text-[var(--foreground)] cursor-pointer"
                                            >
                                                {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                            </button>
                                        </div>
                                    </div>

                                    {passwordError && (
                                        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-medium">
                                            {passwordError}
                                        </div>
                                    )}
                                    {passwordSuccess && (
                                        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs font-semibold">
                                            {tr('¡Contraseña actualizada correctamente!')}
                                        </div>
                                    )}

                                    <div className="flex gap-3 pt-3">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShowPasswordModal(false);
                                                setPasswordError(null);
                                                setPasswordSuccess(false);
                                            }}
                                            className="flex-1 py-3 px-4 rounded-full bg-[var(--background-secondary)] text-[var(--foreground)] text-xs font-bold hover:bg-[var(--border-color)] transition-colors cursor-pointer"
                                        >
                                            {t.common.cancel}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleUpdatePassword}
                                            disabled={isUpdatingPassword}
                                            className="flex-1 py-3 px-4 rounded-full kz-pink-surface border border-white/25 text-white text-xs font-bold hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
                                        >
                                            {isUpdatingPassword ? (
                                                <>
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                    <span>{tr('Guardando...')}</span>
                                                </>
                                            ) : (
                                                tr('Actualizar contraseña')
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>

                {/* Delete Confirmation Modal */}
                <AnimatePresence>
                    {showDeleteConfirm && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="fixed inset-0 z-[6100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
                            onClick={() => setShowDeleteConfirm(false)}
                        >
                            <motion.div
                                initial={{ scale: 0.9, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.9, opacity: 0 }}
                                className="bg-[var(--card-bg)] rounded-3xl p-6 max-w-md w-full border border-[var(--border-color)] shadow-2xl max-h-[90dvh] overflow-y-auto no-scrollbar"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <div className="text-center mb-6">
                                    <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
                                        <Trash2 className="w-8 h-8 text-red-500" />
                                    </div>
                                    <h3 className="text-xl font-bold text-[var(--foreground)] mb-2">
                                        {t.profile.deleteAccountConfirm}
                                    </h3>
                                    <p className="text-[var(--foreground-tertiary)] text-sm mb-4">
                                        {tr('Esta acción no se puede deshacer. Escribe')} <strong>{language === 'en' ? 'confirm' : language === 'fr' ? 'confirmer' : language === 'de' ? 'bestätigen' : language === 'it' ? 'conferma' : 'confirmar'}</strong>.
                                    </p>
                                    <input 
                                        type="text" 
                                        value={deleteInput}
                                        onChange={(e) => setDeleteInput(e.target.value)}
                                        placeholder={tr('Escribe confirmar')} 
                                        className="w-full bg-[var(--background-secondary)] text-[var(--foreground)] px-4 py-3 rounded-xl border border-[var(--border-color)] focus:border-red-500 outline-none"
                                    />
                                    {deleteError && (
                                        <p className="text-red-500 text-xs mt-3">{deleteError}</p>
                                    )}
                                </div>
                                <div className="flex gap-3">
                                    <Button
                                        onClick={() => {
                                            setShowDeleteConfirm(false);
                                            setDeleteError(null);
                                        }}
                                        className="flex-1 !bg-[var(--background-secondary)] !text-[var(--foreground)]"
                                    >
                                        {t.common.cancel}
                                    </Button>
                                    <Button
                                        onClick={handleDeleteAccount}
                                        disabled={!['confirmar', 'confirm', 'confirmer', 'bestätigen', 'conferma'].includes(deleteInput.trim().toLowerCase()) || isDeleting}
                                        className="flex-1 !bg-red-500 hover:!bg-red-600 !text-white disabled:opacity-50"
                                    >
                                        {isDeleting ? '...' : t.common.delete}
                                    </Button>
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>

                <FeedbackModal 
                    isOpen={showFeedbackModal} 
                    onClose={() => setShowFeedbackModal(false)} 
                />

                {/* Modal: Cómo gestionar o cancelar la suscripción */}
                <AnimatePresence>
                    {showCancelModal && (
                        <div className="fixed inset-0 z-[7000] flex items-center justify-center p-4">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.14 }}
                                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                                onClick={() => setShowCancelModal(false)}
                            />
                            <motion.div
                                initial={{ scale: 0.94, opacity: 0, y: 14 }}
                                animate={{ scale: 1, opacity: 1, y: 0 }}
                                exit={{ scale: 0.96, opacity: 0, y: 8 }}
                                transition={{ type: 'spring', damping: 26, stiffness: 360 }}
                                onClick={(e) => e.stopPropagation()}
                                className="relative z-10 w-full max-w-md max-h-[84dvh] flex flex-col bg-[var(--card-bg)] rounded-3xl shadow-2xl border border-[var(--border-color)] overflow-hidden"
                            >
                                {/* Floating modal header with Pink Kloe icon */}
                                <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-color)]/70 shrink-0">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-2xl bg-[var(--brand-pink)]/10 flex items-center justify-center shrink-0">
                                            <img
                                                src="/kloe-blink-open.png"
                                                alt="Kloe"
                                                className="w-8 h-8 object-contain select-none"
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-base font-bold text-[var(--foreground)] tracking-tight truncate">
                                                {tr('Gestionar o cancelar suscripción')}
                                            </h3>
                                            <p className="text-xs text-[var(--foreground-tertiary)]">
                                                Klozet Pro
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setShowCancelModal(false)}
                                        className="w-9 h-9 rounded-full bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:text-[var(--foreground)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                        aria-label={tr('Cerrar')}
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>

                                <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4 text-left">
                                    {/* Web subscription portal (RevenueCat Web Billing) — hidden inside native mobile app */}
                                    {!isNativeMobile && (
                                        <div className="p-4 rounded-2xl bg-[var(--background-secondary)] space-y-3">
                                            <div className="text-xs font-bold text-[var(--foreground)] uppercase tracking-wider">
                                                {tr('Pagos por Web')}
                                            </div>
                                            <p className="text-xs text-[var(--foreground-secondary)] leading-relaxed">
                                                {tr('Si te suscribiste desde el navegador web, puedes cancelar o cambiar de plan desde tu portal de suscripción:')}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={handleOpenStripePortal}
                                                disabled={isOpeningPortal}
                                                className="w-full h-11 px-4 rounded-full bg-[var(--brand-pink)] text-white text-xs font-bold hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                            >
                                                {isOpeningPortal ? (
                                                    <>
                                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                        <span>{tr('Abriendo portal...')}</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <ExternalLink className="w-3.5 h-3.5" />
                                                        <span>{tr('Abrir portal de suscripción')}</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    )}

                                    {/* Apple ID subscriptions */}
                                    <div className="p-4 rounded-2xl bg-[var(--background-secondary)] space-y-3">
                                        <p className="text-xs text-[var(--foreground-secondary)] leading-relaxed">
                                            {tr('Si te suscribiste desde tu iPhone o iPad, tu suscripción está vinculada a tu Apple ID y se cancela o modifica directamente en Apple:')}
                                        </p>
                                        <a
                                            href="https://apps.apple.com/account/subscriptions"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="w-full h-11 px-4 rounded-full bg-[var(--brand-pink)] text-white text-xs font-bold hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer text-center"
                                        >
                                            <span>{tr('Abrir suscripciones de Apple ID')}</span>
                                            <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                    </div>

                                    <p className="text-xs text-[var(--foreground-tertiary)] px-1 leading-relaxed">
                                        <strong>Importante:</strong> Al cancelar, mantienes todos los beneficios de Klozet Pro hasta {formatNextPaymentDate() || 'el fin del periodo'} sin cobros adicionales.
                                    </p>
                                </div>

                                <div className="px-5 py-3.5 border-t border-[var(--border-color)]/70 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => setShowCancelModal(false)}
                                        className="w-full py-2.5 px-4 rounded-full bg-[var(--background-secondary)] text-[var(--foreground)] text-xs font-bold hover:bg-[var(--border-color)] transition-colors cursor-pointer"
                                    >
                                        {tr('Cerrar')}
                                    </button>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>

                <LegalModal
                    type={legalModal}
                    onClose={() => setLegalModal(null)}
                />

                {/* Version & Legal Footer */}
                <motion.div variants={itemVariants} className="text-center mt-8 pb-4">
                    <p className="text-[11px] text-[var(--foreground-tertiary)] mb-3 leading-relaxed">
                        {tr('Al usar Klozet, aceptas nuestros')} <br className="sm:hidden" />
                        <button
                            type="button"
                            onClick={() => setLegalModal('terms')}
                            className="underline hover:text-[var(--foreground)] transition-colors cursor-pointer"
                        >
                            {tr('Términos de Servicio')}
                        </button>{' '}
                        &amp;{' '}
                        <button
                            type="button"
                            onClick={() => setLegalModal('privacy')}
                            className="underline hover:text-[var(--foreground)] transition-colors cursor-pointer"
                        >
                            {tr('Política de Privacidad')}
                        </button>
                        .
                    </p>
                    <div className="flex items-center justify-center gap-2 text-xs text-[var(--foreground-tertiary)]">
                        <Smartphone className="w-3 h-3" />
                        <span>Klozet v1.0.0</span>
                    </div>
                </motion.div>
            </motion.div>
        </div>
    );
}
