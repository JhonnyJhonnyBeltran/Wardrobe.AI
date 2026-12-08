'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Moon, Sun, Globe, Smartphone, Trash2, Loader2 } from 'lucide-react';
import { Card, Button } from '@/components';
import { useRouter } from 'next/navigation';
import { useTheme } from '@/store/themeStore';
import { useLanguageStore, SUPPORTED_LANGUAGES } from '@/store/languageStore';
import { useUser } from '@/store/userStore';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { supabase } from '@/lib/supabase/client';
import { toast } from 'sonner';

const GENERAL_COPY = {
  es: {
    back: 'Volver',
    title: 'Ajustes generales',
    appearance: 'Apariencia',
    theme: 'Tema',
    themeDesc: 'Cambia entre modo claro y oscuro',
    auto: 'Auto',
    light: 'Claro',
    dark: 'Oscuro',
    languageSection: 'Idioma',
    languageTitle: 'Idioma de la aplicación',
    languageDesc: 'Cambia el idioma de la app y las notificaciones',
    deviceSection: 'Dispositivo',
    appVersion: 'Versión de la app',
    dangerZone: 'Zona de peligro',
    deleteAccount: 'Eliminar cuenta',
    deleteAccountDesc: 'Elimina permanentemente tu cuenta y todos tus datos',
    deleteModalTitle: '¿Eliminar cuenta?',
    deleteModalBody: 'Esta acción no se puede deshacer. Todos tus datos, prendas y outfits serán eliminados permanentemente.',
    deleting: 'Eliminando...',
    deletedToast: 'Tu cuenta ha sido eliminada permanentemente.',
    deleteError: 'Error al eliminar la cuenta. Inténtalo más tarde.',
  },
  en: {
    back: 'Back',
    title: 'General settings',
    appearance: 'Appearance',
    theme: 'Theme',
    themeDesc: 'Switch between light and dark mode',
    auto: 'Auto',
    light: 'Light',
    dark: 'Dark',
    languageSection: 'Language',
    languageTitle: 'App language',
    languageDesc: 'Changes the language for the app and notifications',
    deviceSection: 'Device',
    appVersion: 'App version',
    dangerZone: 'Danger zone',
    deleteAccount: 'Delete account',
    deleteAccountDesc: 'Permanently delete your account and all your data',
    deleteModalTitle: 'Delete account?',
    deleteModalBody: 'This action cannot be undone. All your data, clothes, and outfits will be permanently deleted.',
    deleting: 'Deleting...',
    deletedToast: 'Your account has been permanently deleted.',
    deleteError: 'Could not delete account. Try again later.',
  },
  fr: {
    back: 'Retour',
    title: 'Paramètres généraux',
    appearance: 'Apparence',
    theme: 'Thème',
    themeDesc: 'Alterne entre le mode clair et sombre',
    auto: 'Auto',
    light: 'Clair',
    dark: 'Sombre',
    languageSection: 'Langue',
    languageTitle: 'Langue de l’application',
    languageDesc: 'Change la langue de l’app et des notifications',
    deviceSection: 'Appareil',
    appVersion: 'Version de l’app',
    dangerZone: 'Zone de danger',
    deleteAccount: 'Supprimer le compte',
    deleteAccountDesc: 'Supprime définitivement ton compte et toutes tes données',
    deleteModalTitle: 'Supprimer le compte ?',
    deleteModalBody: 'Cette action est irréversible. Toutes tes données, vêtements et tenues seront définitivement supprimés.',
    deleting: 'Suppression...',
    deletedToast: 'Ton compte a été supprimé définitivement.',
    deleteError: 'Impossible de supprimer le compte. Réessaie plus tard.',
  },
  de: {
    back: 'Zurück',
    title: 'Allgemeine Einstellungen',
    appearance: 'Darstellung',
    theme: 'Design',
    themeDesc: 'Zwischen hellem und dunklem Modus wechseln',
    auto: 'Auto',
    light: 'Hell',
    dark: 'Dunkel',
    languageSection: 'Sprache',
    languageTitle: 'App-Sprache',
    languageDesc: 'Ändert die Sprache der App und der Benachrichtigungen',
    deviceSection: 'Gerät',
    appVersion: 'App-Version',
    dangerZone: 'Gefahrenbereich',
    deleteAccount: 'Konto löschen',
    deleteAccountDesc: 'Löscht dein Konto und alle Daten dauerhaft',
    deleteModalTitle: 'Konto löschen?',
    deleteModalBody: 'Diese Aktion kann nicht rückgängig gemacht werden. Alle Daten, Kleidungsstücke und Outfits werden gelöscht.',
    deleting: 'Wird gelöscht...',
    deletedToast: 'Dein Konto wurde dauerhaft gelöscht.',
    deleteError: 'Konto konnte nicht gelöscht werden. Versuche es später erneut.',
  },
  it: {
    back: 'Indietro',
    title: 'Impostazioni generali',
    appearance: 'Aspetto',
    theme: 'Tema',
    themeDesc: 'Passa dalla modalità chiara a quella scura',
    auto: 'Auto',
    light: 'Chiaro',
    dark: 'Scuro',
    languageSection: 'Lingua',
    languageTitle: 'Lingua dell’app',
    languageDesc: 'Cambia la lingua dell’app e delle notifiche',
    deviceSection: 'Dispositivo',
    appVersion: 'Versione app',
    dangerZone: 'Zona pericolosa',
    deleteAccount: 'Elimina account',
    deleteAccountDesc: 'Elimina definitivamente il tuo account e tutti i dati',
    deleteModalTitle: 'Eliminare l’account?',
    deleteModalBody: 'Questa azione non può essere annullata. Tutti i tuoi dati, capi e outfit verranno eliminati definitivamente.',
    deleting: 'Eliminazione...',
    deletedToast: 'Il tuo account è stato eliminato definitivamente.',
    deleteError: 'Impossibile eliminare l’account. Riprova più tardi.',
  },
  pt: {
    back: 'Voltar',
    title: 'Definições gerais',
    appearance: 'Aparência',
    theme: 'Tema',
    themeDesc: 'Alterna entre modo claro e escuro',
    auto: 'Auto',
    light: 'Claro',
    dark: 'Escuro',
    languageSection: 'Idioma',
    languageTitle: 'Idioma da aplicação',
    languageDesc: 'Altera o idioma da app e das notificações',
    deviceSection: 'Dispositivo',
    appVersion: 'Versão da app',
    dangerZone: 'Zona de perigo',
    deleteAccount: 'Eliminar conta',
    deleteAccountDesc: 'Elimina permanentemente a tua conta e todos os dados',
    deleteModalTitle: 'Eliminar conta?',
    deleteModalBody: 'Esta ação não pode ser anulada. Todos os teus dados, peças e outfits serão eliminados permanentemente.',
    deleting: 'A eliminar...',
    deletedToast: 'A tua conta foi eliminada permanentemente.',
    deleteError: 'Erro ao eliminar a conta. Tenta mais tarde.',
  },
} as const;

export default function GeneralSettingsPage() {
  const router = useRouter();
  const { theme, themePreference, setTheme } = useTheme();
  const { user } = useUser();
  const { language, setLanguage } = useLanguageStore();
  const { t } = useTranslation();
  const copy = GENERAL_COPY[language] || GENERAL_COPY.es;
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteAccount = async () => {
    if (!user?.id || isDeleting) return;
    setIsDeleting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const res = await fetch('/api/user/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ userId: user.id }),
      });
      if (!res.ok) {
        const errorJson = await res.json().catch(() => ({}));
        throw new Error(errorJson.error || copy.deleteError);
      }
      toast.success(copy.deletedToast);
      await supabase.auth.signOut();
      router.push('/login');
    } catch (err: any) {
      console.error('Error deleting account:', err);
      toast.error(err.message || copy.deleteError);
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--background)] pb-24 md:pb-8">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="sticky top-0 z-40 glass-strong border-b border-[var(--border-color)] px-4 py-3"
      >
        <div className="flex items-center justify-between max-w-4xl mx-auto">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-[var(--foreground-secondary)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
            {copy.back}
          </button>
          <h1 className="text-lg font-bold text-[var(--foreground)]">{copy.title}</h1>
          <div className="w-20" />
        </div>
      </motion.div>

      <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <h2 className="text-sm font-semibold text-[var(--foreground-secondary)] uppercase tracking-wider mb-4">
            {copy.appearance}
          </h2>
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {theme === 'dark' ? (
                  <Moon className="w-5 h-5 text-[var(--brand-pink)]" />
                ) : (
                  <Sun className="w-5 h-5 text-[var(--brand-pink)]" />
                )}
                <div>
                  <div className="font-medium text-[var(--foreground)]">{copy.theme}</div>
                  <div className="text-xs text-[var(--foreground-tertiary)]">{copy.themeDesc}</div>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setTheme('auto')}
                  title={copy.auto}
                  className={`px-3 py-2 rounded-full text-sm font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                    themePreference === 'auto'
                      ? 'bg-[var(--brand-pink)] text-white'
                      : 'bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:bg-[var(--background-tertiary)]'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  <span className="text-xs">{copy.auto}</span>
                </button>
                <button
                  onClick={() => setTheme('light')}
                  title={copy.light}
                  className={`px-3 py-2 rounded-full text-sm font-medium transition-all cursor-pointer ${
                    themePreference === 'light'
                      ? 'bg-[var(--brand-pink)] text-white'
                      : 'bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:bg-[var(--background-tertiary)]'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setTheme('dark')}
                  title={copy.dark}
                  className={`px-3 py-2 rounded-full text-sm font-medium transition-all cursor-pointer ${
                    themePreference === 'dark'
                      ? 'bg-[var(--brand-pink)] text-white'
                      : 'bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:bg-[var(--background-tertiary)]'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                </button>
              </div>
            </div>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <h2 className="text-sm font-semibold text-[var(--foreground-secondary)] uppercase tracking-wider mb-4">
            {copy.languageSection}
          </h2>
          <Card className="p-5">
            <div className="flex items-center gap-3 mb-4">
              <Globe className="w-5 h-5 text-[var(--brand-pink)]" />
              <div>
                <div className="font-medium text-[var(--foreground)]">{copy.languageTitle}</div>
                <div className="text-xs text-[var(--foreground-tertiary)]">{copy.languageDesc}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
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
                    className={`min-h-[44px] px-3.5 py-2.5 rounded-full text-sm font-medium transition-all flex items-center justify-between gap-2 border cursor-pointer active:scale-[0.98] ${
                      isSelected
                        ? 'bg-[var(--brand-pink)] text-white border-[var(--brand-pink)] shadow-md shadow-[var(--brand-pink)]/20'
                        : 'bg-[var(--background-secondary)] text-[var(--foreground)] border-[var(--border-color)] hover:bg-[var(--background-tertiary)]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-base" role="img" aria-label={lang.name}>{lang.flag}</span>
                      <span>{lang.nativeName}</span>
                    </span>
                    {isSelected && <span className="w-2 h-2 rounded-full bg-white shadow-xs shrink-0" />}
                  </button>
                );
              })}
            </div>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <h2 className="text-sm font-semibold text-[var(--foreground-secondary)] uppercase tracking-wider mb-4">
            {copy.deviceSection}
          </h2>
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <Smartphone className="w-5 h-5 text-[var(--brand-pink)]" />
              <div>
                <div className="font-medium text-[var(--foreground)]">{copy.appVersion}</div>
                <div className="text-xs text-[var(--foreground-tertiary)]">Klozet v1.0.0</div>
              </div>
            </div>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
          <h2 className="text-sm font-semibold text-red-500 uppercase tracking-wider mb-4">
            {copy.dangerZone}
          </h2>
          <Card className="p-5 border-red-500/20">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5 text-red-500" />
                </div>
                <div>
                  <div className="font-medium text-[var(--foreground)]">{copy.deleteAccount}</div>
                  <div className="text-xs text-[var(--foreground-tertiary)]">{copy.deleteAccountDesc}</div>
                </div>
              </div>
              <Button onClick={() => setShowDeleteConfirm(true)} className="!bg-red-500 hover:!bg-red-600 !text-white">
                {t.common.delete}
              </Button>
            </div>
          </Card>
        </motion.div>

        {showDeleteConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
            onClick={() => setShowDeleteConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-[var(--card-bg)] rounded-3xl p-6 max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-center mb-6">
                <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
                  <Trash2 className="w-8 h-8 text-red-500" />
                </div>
                <h3 className="text-xl font-bold text-[var(--foreground)] mb-2">{copy.deleteModalTitle}</h3>
                <p className="text-[var(--foreground-tertiary)] text-sm">{copy.deleteModalBody}</p>
              </div>
              <div className="flex gap-3">
                <Button
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={isDeleting}
                  className="flex-1 !bg-[var(--background-secondary)] !text-[var(--foreground)]"
                >
                  {t.common.cancel}
                </Button>
                <Button
                  onClick={handleDeleteAccount}
                  disabled={isDeleting}
                  className="flex-1 !bg-red-500 hover:!bg-red-600 !text-white flex items-center justify-center gap-2"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {copy.deleting}
                    </>
                  ) : (
                    t.common.delete
                  )}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
