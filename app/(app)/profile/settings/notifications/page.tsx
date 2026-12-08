'use client';

/**
 * Notifications Settings Page - Localized in all 6 supported languages
 */

import { motion } from 'framer-motion';
import { ChevronLeft, Mail, Smartphone, Heart, MessageCircle, UserPlus, Send } from 'lucide-react';
import { Card } from '@/components';
import { useRouter } from 'next/navigation';
import { useNotificationSettingsStore, NotificationSettings } from '@/store/notificationSettingsStore';
import { useLanguageStore } from '@/store/languageStore';
import { sendSystemNotification, requestSystemNotificationPermission } from '@/lib/notifications/desktopNotification';
import { resolveNotificationLanguage, type SupportedNotificationLang } from '@/lib/notifications/notificationCopy';
import { toast } from 'sonner';
import { useState, useEffect } from 'react';
import { useUser } from '@/store/userStore';
import Image from 'next/image';

const NOTIF_SETTINGS_COPY: Record<
    SupportedNotificationLang,
    {
        back: string;
        title: string;
        systemSection: string;
        pushTitle: string;
        pushDesc: string;
        testHint: string;
        testBtn: string;
        testBody: string;
        testSent: string;
        testCheckPerm: string;
        permEnabled: string;
        permBlocked: string;
        permPrompt: string;
        activitySection: string;
        followsTitle: string;
        followsDesc: string;
        likesTitle: string;
        likesDesc: string;
        commentsTitle: string;
        commentsDesc: string;
        remindersTitle: string;
        remindersDesc: string;
        emailSection: string;
        emailTitle: string;
        emailDesc: string;
    }
> = {
    es: {
        back: 'Volver',
        title: 'Notificaciones',
        systemSection: 'Avisos del sistema',
        pushTitle: 'Notificaciones push',
        pushDesc: 'Alertas en tu dispositivo incluso con la app cerrada',
        testHint: 'Envía un aviso de prueba a este dispositivo',
        testBtn: 'Probar aviso',
        testBody: 'Las notificaciones de Klozet funcionan correctamente.',
        testSent: 'Notificación de prueba enviada',
        testCheckPerm: 'Revisa los permisos de notificación en los ajustes del dispositivo.',
        permEnabled: 'Notificaciones activadas',
        permBlocked: 'Notificaciones bloqueadas en los ajustes del dispositivo',
        permPrompt: 'Activa los permisos de notificación en tu dispositivo',
        activitySection: 'Actividad y comunidad',
        followsTitle: 'Seguidores',
        followsDesc: 'Nuevos seguidores y solicitudes',
        likesTitle: 'Me gusta',
        likesDesc: 'Me gusta en tus publicaciones',
        commentsTitle: 'Comentarios',
        commentsDesc: 'Comentarios y respuestas en tus looks',
        remindersTitle: 'Recordatorios y Kloe',
        remindersDesc: 'Avisos diarios de outfit y armario',
        emailSection: 'Correo electrónico',
        emailTitle: 'Novedades por email',
        emailDesc: 'Resúmenes periódicos en tu correo',
    },
    en: {
        back: 'Back',
        title: 'Notifications',
        systemSection: 'System alerts',
        pushTitle: 'Push notifications',
        pushDesc: 'Alerts on your device even when the app is closed',
        testHint: 'Send a test notification to this device',
        testBtn: 'Test alert',
        testBody: 'Klozet notifications are working properly.',
        testSent: 'Test notification sent',
        testCheckPerm: 'Check notification permissions in your device settings.',
        permEnabled: 'Notifications enabled',
        permBlocked: 'Notifications are blocked in device settings',
        permPrompt: 'Enable notification permissions on your device',
        activitySection: 'Activity & community',
        followsTitle: 'Followers',
        followsDesc: 'New followers and requests',
        likesTitle: 'Likes',
        likesDesc: 'Likes on your posts',
        commentsTitle: 'Comments',
        commentsDesc: 'Comments and replies on your looks',
        remindersTitle: 'Reminders & Kloe',
        remindersDesc: 'Daily outfit and closet reminders',
        emailSection: 'Email',
        emailTitle: 'Email updates',
        emailDesc: 'Periodic summaries in your inbox',
    },
    fr: {
        back: 'Retour',
        title: 'Notifications',
        systemSection: 'Alertes système',
        pushTitle: 'Notifications push',
        pushDesc: 'Alertes sur ton appareil même app fermée',
        testHint: 'Envoyer une notification test sur cet appareil',
        testBtn: 'Tester',
        testBody: 'Les notifications Klozet fonctionnent correctement.',
        testSent: 'Notification test envoyée',
        testCheckPerm: 'Vérifie les autorisations dans les réglages de ton appareil.',
        permEnabled: 'Notifications activées',
        permBlocked: 'Notifications bloquées dans les réglages',
        permPrompt: 'Active les notifications sur ton appareil',
        activitySection: 'Activité et communauté',
        followsTitle: 'Abonnés',
        followsDesc: 'Nouveaux abonnés et demandes',
        likesTitle: 'J’aime',
        likesDesc: 'J’aime sur tes publications',
        commentsTitle: 'Commentaires',
        commentsDesc: 'Commentaires et réponses sur tes looks',
        remindersTitle: 'Rappels et Kloe',
        remindersDesc: 'Rappels quotidiens de tenues et dressing',
        emailSection: 'E-mail',
        emailTitle: 'Nouveautés par e-mail',
        emailDesc: 'Résumés périodiques par e-mail',
    },
    de: {
        back: 'Zurück',
        title: 'Benachrichtigungen',
        systemSection: 'Systemhinweise',
        pushTitle: 'Push-Benachrichtigungen',
        pushDesc: 'Hinweise auf deinem Gerät, auch bei geschlossener App',
        testHint: 'Testbenachrichtigung an dieses Gerät senden',
        testBtn: 'Testen',
        testBody: 'Klozet-Benachrichtigungen funktionieren einwandfrei.',
        testSent: 'Testbenachrichtigung gesendet',
        testCheckPerm: 'Prüfe die Berechtigungen in deinen Geräteeinstellungen.',
        permEnabled: 'Benachrichtigungen aktiviert',
        permBlocked: 'Benachrichtigungen in den Einstellungen blockiert',
        permPrompt: 'Aktiviere Benachrichtigungen auf deinem Gerät',
        activitySection: 'Aktivität & Community',
        followsTitle: 'Follower',
        followsDesc: 'Neue Follower und Anfragen',
        likesTitle: 'Gefällt mir',
        likesDesc: 'Likes für deine Beiträge',
        commentsTitle: 'Kommentare',
        commentsDesc: 'Kommentare und Antworten zu deinen Looks',
        remindersTitle: 'Erinnerungen & Kloe',
        remindersDesc: 'Tägliche Outfit- und Schrank-Erinnerungen',
        emailSection: 'E-Mail',
        emailTitle: 'E-Mail-Updates',
        emailDesc: 'Regelmäßige Zusammenfassungen per E-Mail',
    },
    it: {
        back: 'Indietro',
        title: 'Notifiche',
        systemSection: 'Avvisi di sistema',
        pushTitle: 'Notifiche push',
        pushDesc: 'Avvisi sul dispositivo anche ad app chiusa',
        testHint: 'Invia una notifica di prova a questo dispositivo',
        testBtn: 'Prova avviso',
        testBody: 'Le notifiche di Klozet funzionano correttamente.',
        testSent: 'Notifica di prova inviata',
        testCheckPerm: 'Controlla i permessi di notifica nelle impostazioni.',
        permEnabled: 'Notifiche attivate',
        permBlocked: 'Notifiche bloccate nelle impostazioni',
        permPrompt: 'Attiva i permessi di notifica sul dispositivo',
        activitySection: 'Attività e community',
        followsTitle: 'Follower',
        followsDesc: 'Nuovi follower e richieste',
        likesTitle: 'Mi piace',
        likesDesc: 'Mi piace sui tuoi post',
        commentsTitle: 'Commenti',
        commentsDesc: 'Commenti e risposte ai tuoi look',
        remindersTitle: 'Promemoria e Kloe',
        remindersDesc: 'Promemoria giornalieri di outfit e armadio',
        emailSection: 'Email',
        emailTitle: 'Aggiornamenti via email',
        emailDesc: 'Riepiloghi periodici nella tua casella',
    },
    pt: {
        back: 'Voltar',
        title: 'Notificações',
        systemSection: 'Alertas do sistema',
        pushTitle: 'Notificações push',
        pushDesc: 'Alertas no teu dispositivo mesmo com a app fechada',
        testHint: 'Envia uma notificação de teste para este dispositivo',
        testBtn: 'Testar alerta',
        testBody: 'As notificações do Klozet funcionam corretamente.',
        testSent: 'Notificação de teste enviada',
        testCheckPerm: 'Verifica as permissões nas definições do dispositivo.',
        permEnabled: 'Notificações ativadas',
        permBlocked: 'Notificações bloqueadas nas definições',
        permPrompt: 'Ativa as permissões de notificação no dispositivo',
        activitySection: 'Atividade e comunidade',
        followsTitle: 'Seguidores',
        followsDesc: 'Novos seguidores e pedidos',
        likesTitle: 'Gostos',
        likesDesc: 'Gostos nas tuas publicações',
        commentsTitle: 'Comentários',
        commentsDesc: 'Comentários e respostas nos teus looks',
        remindersTitle: 'Lembretes e Kloe',
        remindersDesc: 'Lembretes diários de outfit e armário',
        emailSection: 'E-mail',
        emailTitle: 'Novidades por e-mail',
        emailDesc: 'Resumos periódicos no teu e-mail',
    },
};

interface ToggleSwitchProps {
    enabled: boolean;
    onChange: (enabled: boolean) => void;
}

function ToggleSwitch({ enabled, onChange }: ToggleSwitchProps) {
    return (
        <button
            type="button"
            onClick={() => onChange(!enabled)}
            className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                enabled ? 'bg-[var(--brand-pink)]' : 'bg-[var(--background-tertiary)]'
            }`}
        >
            <motion.div
                className="absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-md"
                animate={{ x: enabled ? 20 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
            />
        </button>
    );
}

interface NotificationOptionProps {
    icon: React.ReactNode;
    title: string;
    description: string;
    enabled: boolean;
    onChange: (enabled: boolean) => void;
}

function NotificationOption({ icon, title, description, enabled, onChange }: NotificationOptionProps) {
    return (
        <div className="flex items-center justify-between py-3.5 sm:py-4 gap-3 border-b border-[var(--border-color)] last:border-b-0">
            <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-[var(--brand-pink)]/10 flex items-center justify-center shrink-0">
                    {icon}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm text-[var(--foreground)] truncate sm:whitespace-normal">{title}</div>
                    <div className="text-xs text-[var(--foreground-secondary)] line-clamp-2 leading-tight mt-0.5">{description}</div>
                </div>
            </div>
            <div className="shrink-0 pl-1">
                <ToggleSwitch enabled={enabled} onChange={onChange} />
            </div>
        </div>
    );
}

export default function NotificationsPage() {
    const router = useRouter();
    const { user } = useUser();
    const { settings, updateSetting, loadFromDatabase } = useNotificationSettingsStore();
    const language = useLanguageStore((state) => state.language);
    const copy = NOTIF_SETTINGS_COPY[resolveNotificationLanguage(language)];
    const [isTesting, setIsTesting] = useState(false);

    useEffect(() => {
        if (user?.id) {
            loadFromDatabase(user.id);
        }
    }, [user?.id, loadFromDatabase]);

    const handleTogglePopups = async (enabled: boolean) => {
        await updateSetting('popupToasts', enabled, user?.id);
        if (enabled) {
            const permission = await requestSystemNotificationPermission();
            if (permission === 'granted') {
                toast.success(copy.permEnabled);
            } else if (permission === 'denied') {
                toast.error(copy.permBlocked);
            }
        }
    };

    const handleTestNotification = async () => {
        setIsTesting(true);
        const permission = await requestSystemNotificationPermission();
        if (permission === 'granted') {
            const sent = await sendSystemNotification({
                title: 'Klozet',
                body: copy.testBody,
                icon: '/klozet-logo-dark.png',
                data: { url: '/notifications' }
            });
            if (sent) {
                toast.success(copy.testSent);
            } else {
                toast.info(copy.testCheckPerm);
            }
        } else {
            toast.error(copy.permPrompt);
        }
        setIsTesting(false);
    };

    const handleUpdate = (key: keyof NotificationSettings, val: boolean) => {
        updateSetting(key, val, user?.id);
    };

    return (
        <div className="min-h-screen bg-[var(--background)] pb-24 md:pb-8">
            <div className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 min-h-[calc(3.5rem+env(safe-area-inset-top,0px))] apple-glass-bar pt-safe">
                <button
                    onClick={() => router.back()}
                    className="w-9 h-9 flex items-center justify-center rounded-full bg-[var(--background-secondary)] text-[var(--foreground)] hover:bg-[var(--border-color)] transition-colors cursor-pointer shrink-0"
                    aria-label={copy.back}
                >
                    <ChevronLeft className="w-5 h-5" />
                </button>
                <h1 className="text-lg font-bold tracking-tight text-[var(--foreground)] absolute left-1/2 -translate-x-1/2 pointer-events-none">
                    {copy.title}
                </h1>
                <div className="w-9 shrink-0" />
            </div>

            <div className="max-w-4xl mx-auto px-4 py-4 md:py-8 space-y-6">
                <div className="hidden md:flex items-center justify-between mb-6 relative">
                    <button
                        onClick={() => router.back()}
                        className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--card-bg)] border border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition-colors shadow-xs cursor-pointer shrink-0"
                        aria-label={copy.back}
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                    <h1 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--foreground)] absolute left-1/2 -translate-x-1/2">
                        {copy.title}
                    </h1>
                    <div className="w-10 shrink-0" />
                </div>

                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
                    <h2 className="text-xs font-bold text-[var(--foreground-secondary)] uppercase tracking-wider mb-3 px-1">
                        {copy.systemSection}
                    </h2>
                    <Card className="px-4 sm:px-5 divide-y divide-[var(--border-color)]">
                        <NotificationOption
                            icon={<Smartphone className="w-5 h-5 text-[var(--brand-pink)]" />}
                            title={copy.pushTitle}
                            description={copy.pushDesc}
                            enabled={settings.popupToasts}
                            onChange={handleTogglePopups}
                        />
                        <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <span className="text-xs text-[var(--foreground-tertiary)]">{copy.testHint}</span>
                            <button
                                type="button"
                                onClick={handleTestNotification}
                                disabled={isTesting}
                                className="self-start sm:self-auto px-3.5 py-2 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--brand-pink)]/15 text-[var(--foreground)] hover:text-[var(--brand-pink)] border border-[var(--border-color)] text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                            >
                                <Send className="w-3.5 h-3.5" />
                                {copy.testBtn}
                            </button>
                        </div>
                    </Card>
                </motion.div>

                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                    <h2 className="text-xs font-bold text-[var(--foreground-secondary)] uppercase tracking-wider mb-3 px-1">
                        {copy.activitySection}
                    </h2>
                    <Card className="px-4 sm:px-5 divide-y divide-[var(--border-color)]">
                        <NotificationOption
                            icon={<UserPlus className="w-5 h-5 text-[var(--brand-pink)]" />}
                            title={copy.followsTitle}
                            description={copy.followsDesc}
                            enabled={settings.follows}
                            onChange={(val) => handleUpdate('follows', val)}
                        />
                        <NotificationOption
                            icon={<Heart className="w-5 h-5 text-[var(--brand-pink)]" />}
                            title={copy.likesTitle}
                            description={copy.likesDesc}
                            enabled={settings.likes}
                            onChange={(val) => handleUpdate('likes', val)}
                        />
                        <NotificationOption
                            icon={<MessageCircle className="w-5 h-5 text-[var(--brand-pink)]" />}
                            title={copy.commentsTitle}
                            description={copy.commentsDesc}
                            enabled={settings.comments}
                            onChange={(val) => handleUpdate('comments', val)}
                        />
                        <NotificationOption
                            icon={
                                <div className="relative w-6 h-6 flex items-center justify-center">
                                    <Image src="/kloe-logo-large.png" alt="Kloe" width={22} height={22} className="object-contain" />
                                </div>
                            }
                            title={copy.remindersTitle}
                            description={copy.remindersDesc}
                            enabled={settings.reminders}
                            onChange={(val) => handleUpdate('reminders', val)}
                        />
                    </Card>
                </motion.div>

                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                    <h2 className="text-xs font-bold text-[var(--foreground-secondary)] uppercase tracking-wider mb-3 px-1">
                        {copy.emailSection}
                    </h2>
                    <Card className="px-4 sm:px-5">
                        <NotificationOption
                            icon={<Mail className="w-5 h-5 text-[var(--brand-pink)]" />}
                            title={copy.emailTitle}
                            description={copy.emailDesc}
                            enabled={settings.email}
                            onChange={(val) => handleUpdate('email', val)}
                        />
                    </Card>
                </motion.div>
            </div>
        </div>
    );
}
