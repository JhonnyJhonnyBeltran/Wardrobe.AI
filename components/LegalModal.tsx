'use client';

import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Shield, Scale } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import type { Language } from '@/lib/i18n/translations';

export type LegalDocumentType = 'privacy' | 'terms' | null;

interface LegalModalProps {
  type: LegalDocumentType;
  onClose: () => void;
}

interface LegalSection {
  heading: string;
  body?: string;
  bullets?: string[];
}

interface LegalLocaleCopy {
  close: string;
  privacyTitle: string;
  privacySubtitle: string;
  termsTitle: string;
  termsSubtitle: string;
  privacySections: LegalSection[];
  termsSections: LegalSection[];
}

const LEGAL_COPY: Record<Language, LegalLocaleCopy> = {
  es: {
    close: 'Cerrar',
    privacyTitle: 'Política de Privacidad',
    privacySubtitle: 'RGPD & LOPDGDD · Versión 2.4',
    termsTitle: 'Términos de Servicio',
    termsSubtitle: 'Condiciones de Uso · Versión 2.2',
    privacySections: [
      {
        heading: '1. Responsable del Tratamiento',
        body: 'El responsable del tratamiento de los datos recabados a través de Klozet (web y app móvil) es el equipo titular de Klozet con sede en España (contacto: klozet.enterprise@gmail.com).',
      },
      {
        heading: '2. Datos Recabados y Finalidad',
        bullets: [
          'Identificación y Cuenta: correo electrónico, nombre de usuario y credenciales cifradas para autenticación y perfil.',
          'Fotografías de Prendas y Armario: imágenes subidas voluntariamente para digitalización, etiquetado y creación de outfits.',
          'Preferencias de Estilo y Colorimetría: respuestas del cuestionario inicial utilizadas para personalizar las sugerencias de Kloe.',
          'Ubicación (opcional): coordenadas GPS únicamente cuando activas la ubicación para mostrar el clima local en tu calendario y widget.',
          'Datos Técnicos: datos mínimos de sesión y dispositivo para estabilidad y seguridad.',
        ],
      },
      {
        heading: '3. Base Jurídica del Tratamiento',
        body: 'La base legal es la ejecución de la relación contractual (Términos de Servicio) para prestar las funciones del armario virtual y la red social, así como tu consentimiento explícito para funciones opcionales como notificaciones push o ubicación GPS.',
      },
      {
        heading: '4. Proveedores Encargados del Tratamiento',
        body: 'Klozet no vende datos personales a terceros. Solo trabajamos con proveedores de infraestructura auditados: Supabase Inc. (base de datos y almacenamiento cifrado), Stripe Inc. / Apple App Store (pagos y suscripciones) y Google Cloud Gemini API (análisis visual de prendas sin entrenamiento de modelos de terceros).',
      },
      {
        heading: '5. Derechos del Usuario (ARCO-POL)',
        body: 'Conforme al RGPD y la LOPDGDD tienes derecho de acceso, rectificación, supresión ("Derecho al Olvido"), limitación y portabilidad. Puedes eliminar tu cuenta en cualquier momento desde Ajustes o escribiendo a soporte@klozet.es.',
      },
      {
        heading: '6. Conservación de los Datos',
        body: 'Tus datos se conservan mientras mantengas tu cuenta activa. Al solicitar la eliminación de tu cuenta, se suprimen de forma irrevocable en un plazo máximo de 30 días, salvo obligaciones legales aplicables.',
      },
    ],
    termsSections: [
      {
        heading: '1. Aceptación y Objeto del Servicio',
        body: 'El acceso y uso de Klozet (klozet.es y sus apps móviles) implica la aceptación plena de estos Términos de Servicio. Klozet ofrece un armario virtual, red social de moda y asistencia de estilismo con Kloe.',
      },
      {
        heading: '2. Registro, Cuenta y Seguridad',
        bullets: [
          'Aportar información verídica y mantener actualizado tu correo electrónico.',
          'Custodiar tus credenciales de acceso y ser responsable de la actividad de tu cuenta.',
          'Tener al menos 14 años o contar con consentimiento de tus tutores legales.',
        ],
      },
      {
        heading: '3. Propiedad Intelectual y Contenido',
        body: 'Conservas en todo momento la titularidad sobre tus fotografías, outfits y comentarios. Al publicar contenido públicamente, otorgas a Klozet una licencia no exclusiva y gratuita para mostrarlo dentro de la plataforma. El código, diseño, logotipos y marca Klozet son propiedad exclusiva de sus creadores.',
      },
      {
        heading: '4. Normas de Convivencia',
        body: 'Queda prohibido publicar contenido ofensivo, violento, con desnudez explícita o que vulnere la intimidad de terceros, acosar a otros usuarios, suplantar identidades o extraer datos de forma automatizada.',
      },
      {
        heading: '5. Suscripciones Premium y Cancelación',
        bullets: [
          'Renovación Automática: las suscripciones mensuales o anuales se renuevan automáticamente salvo cancelación previa.',
          'Cancelación: puedes cancelar en cualquier momento desde Ajustes (Stripe, Apple ID o Google Play), manteniendo acceso hasta fin de periodo.',
          'Suscripciones Permanentes: las membresías permanentes concedidas por Klozet no tienen cobros ni renovaciones periódicas.',
        ],
      },
      {
        heading: '6. Limitación de Responsabilidad y Legislación',
        body: 'Klozet se presta "tal cual" y "según disponibilidad". Estas condiciones se rigen por la legislación española y los Juzgados y Tribunales competentes conforme a la normativa de consumidores.',
      },
    ],
  },
  en: {
    close: 'Close',
    privacyTitle: 'Privacy Policy',
    privacySubtitle: 'GDPR Compliant · Version 2.4',
    termsTitle: 'Terms of Service',
    termsSubtitle: 'Terms of Use · Version 2.2',
    privacySections: [
      {
        heading: '1. Data Controller',
        body: 'The data controller for personal information collected through Klozet (web and mobile app) is the Klozet team based in Spain (contact: klozet.enterprise@gmail.com).',
      },
      {
        heading: '2. Data Collected & Purpose',
        bullets: [
          'Account & Identity: email address, username, and encrypted credentials for authentication and profile management.',
          'Garment & Wardrobe Photos: images voluntarily uploaded to digitize items, tag garments, and create outfits.',
          'Style & Colorimetry Preferences: onboarding answers used solely to personalize Kloe styling suggestions.',
          'Location (optional): GPS coordinates used only when enabled to show live local weather in your calendar and widget.',
          'Technical Data: minimal session and device diagnostics for app stability and security.',
        ],
      },
      {
        heading: '3. Legal Basis',
        body: 'Processing is based on the performance of our contract (Terms of Service) to deliver the virtual wardrobe and social platform, and on your explicit consent for optional features such as push notifications or GPS location.',
      },
      {
        heading: '4. Data Processors',
        body: 'Klozet never sells personal data to third parties. We only work with audited infrastructure providers: Supabase Inc. (encrypted database and storage), Stripe Inc. / Apple App Store (payments and subscriptions), and Google Cloud Gemini API (visual garment analysis without training third-party models).',
      },
      {
        heading: '5. Your Rights (GDPR)',
        body: 'You have the right to access, rectify, erase ("Right to be Forgotten"), restrict, and export your personal data. You can delete your account anytime from Settings or by emailing soporte@klozet.es.',
      },
      {
        heading: '6. Data Retention',
        body: 'Data is retained while your account remains active. Upon requesting account deletion, your personal data is permanently deleted within 30 days, except where retention is required by law.',
      },
    ],
    termsSections: [
      {
        heading: '1. Acceptance & Scope',
        body: 'Accessing or using Klozet (klozet.es and its mobile apps) implies full acceptance of these Terms of Service. Klozet provides a digital wardrobe, fashion community, and AI styling assistant (Kloe).',
      },
      {
        heading: '2. Registration & Account Security',
        bullets: [
          'Provide accurate information and keep your email address up to date.',
          'Keep your login credentials secure; you are responsible for activity under your account.',
          'Be at least 14 years old or have legal guardian consent.',
        ],
      },
      {
        heading: '3. Intellectual Property & User Content',
        body: 'You retain full ownership of your photos, outfits, and comments. By posting publicly, you grant Klozet a non-exclusive, royalty-free license to display that content within the platform. Klozet code, design, logos, and trademarks remain our exclusive property.',
      },
      {
        heading: '4. Community Guidelines',
        body: 'Posting offensive, violent, sexually explicit, or privacy-violating content, harassing other users, impersonating others, or scraping data automatically is strictly prohibited.',
      },
      {
        heading: '5. Premium Subscriptions & Cancellation',
        bullets: [
          'Auto-Renewal: monthly and yearly subscriptions renew automatically unless canceled before the billing date.',
          'Cancellation: cancel anytime in Settings (Stripe, Apple ID, or Google Play) and keep access until the end of the paid cycle.',
          'Permanent Subscriptions: lifetime memberships granted by Klozet incur no recurring charges or renewals.',
        ],
      },
      {
        heading: '6. Liability & Governing Law',
        body: 'Klozet is provided "as is" and "as available". These Terms are governed by Spanish law and competent consumer courts.',
      },
    ],
  },
  fr: {
    close: 'Fermer',
    privacyTitle: 'Politique de confidentialité',
    privacySubtitle: 'RGPD · Version 2.4',
    termsTitle: 'Conditions d’utilisation',
    termsSubtitle: 'Conditions légales · Version 2.2',
    privacySections: [
      {
        heading: '1. Responsable du traitement',
        body: 'Le responsable du traitement des données collectées via Klozet (web et mobile) est l’équipe Klozet basée en Espagne (contact : klozet.enterprise@gmail.com).',
      },
      {
        heading: '2. Données collectées et finalité',
        bullets: [
          'Compte et identité : adresse e-mail, nom d’utilisateur et identifiants chiffrés.',
          'Photos de vêtements : images ajoutées volontairement pour numériser votre dressing et créer des tenues.',
          'Préférences de style : réponses du questionnaire utilisées pour personnaliser Kloe.',
          'Localisation (optionnelle) : position GPS uniquement si activée pour afficher la météo locale dans le calendrier et le widget.',
          'Données techniques : informations minimales de session pour la stabilité et la sécurité.',
        ],
      },
      {
        heading: '3. Base juridique',
        body: 'Le traitement repose sur l’exécution du contrat (Conditions d’utilisation) et sur votre consentement explicite pour les fonctions optionnelles (notifications push, localisation GPS).',
      },
      {
        heading: '4. Sous-traitants',
        body: 'Klozet ne vend jamais vos données. Nous travaillons uniquement avec des prestataires audités : Supabase Inc., Stripe Inc. / Apple App Store et Google Cloud Gemini API.',
      },
      {
        heading: '5. Vos droits (RGPD)',
        body: 'Vous disposez des droits d’accès, rectification, suppression, limitation et portabilité. Vous pouvez supprimer votre compte à tout moment depuis les Paramètres ou via soporte@klozet.es.',
      },
      {
        heading: '6. Conservation des données',
        body: 'Vos données sont conservées tant que votre compte est actif, puis supprimées sous 30 jours maximum après demande de suppression.',
      },
    ],
    termsSections: [
      {
        heading: '1. Acceptation du service',
        body: 'L’utilisation de Klozet implique l’acceptation complète des présentes Conditions d’utilisation.',
      },
      {
        heading: '2. Compte et sécurité',
        bullets: [
          'Fournir des informations exactes et maintenir votre e-mail à jour.',
          'Protéger vos identifiants de connexion.',
          'Avoir au moins 14 ans ou l’accord d’un représentant légal.',
        ],
      },
      {
        heading: '3. Propriété intellectuelle',
        body: 'Vous conservez la propriété de vos photos et tenues. En publiant publiquement, vous accordez à Klozet une licence gratuite pour les afficher dans l’application.',
      },
      {
        heading: '4. Règles de la communauté',
        body: 'Tout contenu offensant, violent, explicite, harcèlement, usurpation d’identité ou extraction automatisée est strictement interdit.',
      },
      {
        heading: '5. Abonnements Premium et annulation',
        bullets: [
          'Renouvellement automatique : mensuel ou annuel sauf annulation préalable.',
          'Annulation : possible à tout moment depuis Paramètres (Stripe, Apple ID ou Google Play).',
          'Abonnements permanents : aucun frais ni renouvellement.',
        ],
      },
      {
        heading: '6. Responsabilité et loi applicable',
        body: 'Klozet est fourni « en l’état ». Les présentes conditions sont régies par le droit espagnol et la réglementation européenne de protection des consommateurs.',
      },
    ],
  },
  de: {
    close: 'Schließen',
    privacyTitle: 'Datenschutzerklärung',
    privacySubtitle: 'DSGVO · Version 2.4',
    termsTitle: 'Nutzungsbedingungen',
    termsSubtitle: 'Rechtliche Hinweise · Version 2.2',
    privacySections: [
      {
        heading: '1. Verantwortlicher',
        body: 'Verantwortlich für die Datenverarbeitung bei Klozet (Web und App) ist das Klozet-Team mit Sitz in Spanien (Kontakt: klozet.enterprise@gmail.com).',
      },
      {
        heading: '2. Erhobene Daten und Zweck',
        bullets: [
          'Konto & Identität: E-Mail-Adresse, Benutzername und verschlüsselte Zugangsdaten.',
          'Kleidungsfotos: freiwillig hochgeladene Bilder für deinen digitalen Kleiderschrank und Outfits.',
          'Stilpräferenzen: Angaben aus dem Onboarding zur Personalisierung von Kloe.',
          'Standort (optional): GPS-Daten nur bei Aktivierung für lokales Wetter in Kalender und Widget.',
          'Technische Daten: minimale Sitzungsdaten für Stabilität und Sicherheit.',
        ],
      },
      {
        heading: '3. Rechtsgrundlage',
        body: 'Rechtsgrundlage ist die Vertragserfüllung (Nutzungsbedingungen) sowie deine ausdrückliche Einwilligung für optionale Funktionen wie Push-Benachrichtigungen oder GPS.',
      },
      {
        heading: '4. Auftragsverarbeiter',
        body: 'Klozet verkauft keine personenbezogenen Daten. Wir nutzen geprüfte Dienstleister: Supabase Inc., Stripe Inc. / Apple App Store und Google Cloud Gemini API.',
      },
      {
        heading: '5. Deine Rechte (DSGVO)',
        body: 'Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung und Datenübertragbarkeit. Du kannst dein Konto jederzeit in den Einstellungen oder per E-Mail an soporte@klozet.es löschen.',
      },
      {
        heading: '6. Speicherdauer',
        body: 'Daten werden gespeichert, solange dein Konto aktiv ist, und nach Löschungsanfrage innerhalb von maximal 30 Tagen endgültig gelöscht.',
      },
    ],
    termsSections: [
      {
        heading: '1. Geltungsbereich',
        body: 'Mit der Nutzung von Klozet akzeptierst du diese Nutzungsbedingungen für den digitalen Kleiderschrank, die Community und den KI-Stylisten Kloe.',
      },
      {
        heading: '2. Konto und Sicherheit',
        bullets: [
          'Korrekte Angaben machen und E-Mail-Adresse aktuell halten.',
          'Zugangsdaten sicher aufbewahren.',
          'Mindestens 14 Jahre alt sein oder Einwilligung der Erziehungsberechtigten besitzen.',
        ],
      },
      {
        heading: '3. Geistiges Eigentum',
        body: 'Du behältst alle Rechte an deinen Fotos und Outfits. Bei öffentlichen Beiträgen räumst du Klozet eine einfache Lizenz zur Anzeige in der App ein.',
      },
      {
        heading: '4. Gemeinschaftsregeln',
        body: 'Beleidigende, gewalttätige oder explizite Inhalte, Belästigung, Identitätsdiebstahl und automatisiertes Scraping sind untersagt.',
      },
      {
        heading: '5. Premium-Abos und Kündigung',
        bullets: [
          'Automatische Verlängerung: monatlich oder jährlich bis zur Kündigung.',
          'Kündigung: jederzeit in den Einstellungen (Stripe, Apple ID oder Google Play).',
          'Dauerhafte Abos: keine Gebühren oder Verlängerungen.',
        ],
      },
      {
        heading: '6. Haftung und geltendes Recht',
        body: 'Klozet wird „wie besehen“ bereitgestellt. Es gilt spanisches Recht unter Wahrung zwingender EU-Verbraucherrechte.',
      },
    ],
  },
  it: {
    close: 'Chiudi',
    privacyTitle: 'Informativa sulla Privacy',
    privacySubtitle: 'GDPR · Versione 2.4',
    termsTitle: 'Termini di Servizio',
    termsSubtitle: 'Condizioni d’uso · Versione 2.2',
    privacySections: [
      {
        heading: '1. Titolare del trattamento',
        body: 'Il titolare del trattamento dei dati raccolti tramite Klozet (web e app mobile) è il team Klozet con sede in Spagna (contatto: klozet.enterprise@gmail.com).',
      },
      {
        heading: '2. Dati raccolti e finalità',
        bullets: [
          'Account e identità: e-mail, nome utente e credenziali cifrate.',
          'Foto di capi e guardaroba: immagini caricate volontariamente per digitalizzare i capi e creare outfit.',
          'Preferenze di stile: risposte del questionario iniziale per personalizzare i consigli di Kloe.',
          'Posizione (opzionale): coordinate GPS solo se attivate per mostrare il meteo locale nel calendario e nel widget.',
          'Dati tecnici: dati minimi di sessione per stabilità e sicurezza.',
        ],
      },
      {
        heading: '3. Base giuridica',
        body: 'Il trattamento si basa sull’esecuzione del contratto (Termini di Servizio) e sul tuo consenso esplicito per funzioni opzionali come notifiche push o GPS.',
      },
      {
        heading: '4. Responsabili del trattamento',
        body: 'Klozet non vende dati personali a terzi. Collaboriamo solo con fornitori certificati: Supabase Inc., Stripe Inc. / Apple App Store e Google Cloud Gemini API.',
      },
      {
        heading: '5. Diritti dell’utente (GDPR)',
        body: 'Hai diritto di accesso, rettifica, cancellazione, limitazione e portabilità. Puoi eliminare il tuo account in qualsiasi momento dalle Impostazioni o scrivendo a soporte@klozet.es.',
      },
      {
        heading: '6. Conservazione dei dati',
        body: 'I dati sono conservati finché l’account è attivo ed eliminati definitivamente entro 30 giorni dalla richiesta di cancellazione.',
      },
    ],
    termsSections: [
      {
        heading: '1. Accettazione del servizio',
        body: 'L’accesso e l’uso di Klozet comportano l’accettazione integrale dei presenti Termini di Servizio.',
      },
      {
        heading: '2. Account e sicurezza',
        bullets: [
          'Fornire dati veritieri e mantenere aggiornata la propria e-mail.',
          'Custodire con cura le credenziali di accesso.',
          'Avere almeno 14 anni o il consenso dei genitori/tutori.',
        ],
      },
      {
        heading: '3. Proprietà intellettuale',
        body: 'Mantieni la piena proprietà delle tue foto e dei tuoi outfit. Pubblicando contenuti pubblici concedi a Klozet una licenza gratuita per mostrarli nell’app.',
      },
      {
        heading: '4. Norme della community',
        body: 'È vietato pubblicare contenuti offensivi, violenti o espliciti, molestare altri utenti, assumere false identità o estrarre dati in modo automatizzato.',
      },
      {
        heading: '5. Abbonamenti Premium e cancellazione',
        bullets: [
          'Rinnovo automatico: mensile o annuale salvo disdetta anticipata.',
          'Cancellazione: possibile in qualsiasi momento da Impostazioni (Stripe, Apple ID o Google Play).',
          'Abbonamenti permanenti: nessun addebito o rinnovo ricorrente.',
        ],
      },
      {
        heading: '6. Responsabilità e legge applicabile',
        body: 'Klozet è fornito "così com’è". I presenti Termini sono regolati dalla legge spagnola e dalle norme UE a tutela dei consumatori.',
      },
    ],
  },
  pt: {
    close: 'Fechar',
    privacyTitle: 'Política de Privacidade',
    privacySubtitle: 'RGPD · Versão 2.4',
    termsTitle: 'Termos de Serviço',
    termsSubtitle: 'Condições de Uso · Versão 2.2',
    privacySections: [
      {
        heading: '1. Responsável pelo tratamento',
        body: 'O responsável pelo tratamento dos dados recolhidos através do Klozet (web e app móvel) é a equipa Klozet sediada em Espanha (contacto: klozet.enterprise@gmail.com).',
      },
      {
        heading: '2. Dados recolhidos e finalidade',
        bullets: [
          'Conta e identidade: e-mail, nome de utilizador e credenciais encriptadas.',
          'Fotos de peças e guarda-roupa: imagens enviadas voluntariamente para digitalizar peças e criar looks.',
          'Preferências de estilo: respostas do questionário inicial para personalizar as sugestões da Kloe.',
          'Localização (opcional): coordenadas GPS apenas quando ativadas para mostrar o clima local no calendário e widget.',
          'Dados técnicos: dados mínimos de sessão para estabilidade e segurança.',
        ],
      },
      {
        heading: '3. Base legal',
        body: 'O tratamento baseia-se na execução do contrato (Termos de Serviço) e no teu consentimento explícito para funções opcionais como notificações push ou localização GPS.',
      },
      {
        heading: '4. Subcontratantes',
        body: 'O Klozet não vende dados pessoais a terceiros. Trabalhamos apenas com fornecedores auditados: Supabase Inc., Stripe Inc. / Apple App Store e Google Cloud Gemini API.',
      },
      {
        heading: '5. Direitos do utilizador (RGPD)',
        body: 'Tens direito de acesso, retificação, apagamento, limitação e portabilidade. Podes eliminar a tua conta a qualquer momento nas Definições ou enviando e-mail para soporte@klozet.es.',
      },
      {
        heading: '6. Conservação dos dados',
        body: 'Os dados são conservados enquanto a conta estiver ativa e apagados de forma irreversível no prazo máximo de 30 dias após pedido de eliminação.',
      },
    ],
    termsSections: [
      {
        heading: '1. Aceitação do serviço',
        body: 'O acesso e utilização do Klozet implicam a aceitação integral destes Termos de Serviço.',
      },
      {
        heading: '2. Registo e segurança',
        bullets: [
          'Fornecer informações verdadeiras e manter o e-mail atualizado.',
          'Proteger as credenciais de acesso da tua conta.',
          'Ter pelo menos 14 anos ou consentimento dos representantes legais.',
        ],
      },
      {
        heading: '3. Propriedade intelectual',
        body: 'Manténs a titularidade total das tuas fotos e looks. Ao publicar conteúdo público, concedes ao Klozet uma licença gratuita para o exibir na plataforma.',
      },
      {
        heading: '4. Regras da comunidade',
        body: 'É proibido publicar conteúdo ofensivo, violento ou explícito, assediar outros utilizadores, usurpar identidades ou extrair dados automaticamente.',
      },
      {
        heading: '5. Subscrições Premium e cancelamento',
        bullets: [
          'Renovação automática: mensal ou anual salvo cancelamento prévio.',
          'Cancelamento: possível a qualquer momento nas Definições (Stripe, Apple ID ou Google Play).',
          'Subscrições permanentes: sem cobranças nem renovações periódicas.',
        ],
      },
      {
        heading: '6. Responsabilidade e legislação',
        body: 'O Klozet é fornecido "tal como está". Estes termos regem-se pela legislação espanhola e pelas normas europeias de proteção do consumidor.',
      },
    ],
  },
};

export default function LegalModal({ type, onClose }: LegalModalProps) {
  const { language } = useTranslation();
  const copy = LEGAL_COPY[language] || LEGAL_COPY.es;

  useEffect(() => {
    if (!type) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [type, onClose]);

  const isPrivacy = type === 'privacy';
  const sections = isPrivacy ? copy.privacySections : copy.termsSections;

  return (
    <AnimatePresence>
      {type && (
        <div className="fixed inset-0 z-[7200] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 14 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 8 }}
            transition={{ type: 'spring', damping: 26, stiffness: 360 }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full max-w-lg max-h-[84dvh] flex flex-col bg-[var(--card-bg)] rounded-3xl border border-[var(--border-color)] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-color)]/70 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-[var(--brand-pink)]/10 text-[var(--brand-pink)] flex items-center justify-center shrink-0">
                  {isPrivacy ? <Shield className="w-4.5 h-4.5" /> : <Scale className="w-4.5 h-4.5" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[var(--foreground)] tracking-tight truncate">
                    {isPrivacy ? copy.privacyTitle : copy.termsTitle}
                  </h3>
                  <p className="text-[11px] text-[var(--foreground-tertiary)]">
                    {isPrivacy ? copy.privacySubtitle : copy.termsSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:text-[var(--foreground)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label={copy.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 text-xs sm:text-[13px] leading-relaxed text-[var(--foreground-secondary)] space-y-5">
              {sections.map((sec) => (
                <section key={sec.heading} className="space-y-1.5">
                  <h4 className="text-sm font-bold text-[var(--foreground)]">{sec.heading}</h4>
                  {sec.body && <p>{sec.body}</p>}
                  {sec.bullets && (
                    <ul className="list-disc pl-4 space-y-1.5">
                      {sec.bullets.map((b, idx) => (
                        <li key={idx}>{b}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-[var(--border-color)]/70 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-full bg-[var(--background-secondary)] text-[var(--foreground)] text-xs font-bold hover:bg-[var(--border-color)] transition-colors cursor-pointer"
              >
                {copy.close}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
