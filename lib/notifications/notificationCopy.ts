import type { Language } from '@/lib/i18n/translations';

export type SupportedNotificationLang = Language; // 'es' | 'en' | 'fr' | 'de' | 'it' | 'pt'

const VALID_LANGS = new Set<string>(['es', 'en', 'fr', 'de', 'it', 'pt']);

export function resolveNotificationLanguage(raw?: string | null): SupportedNotificationLang {
  if (!raw || typeof raw !== 'string') return 'es';
  const clean = raw.toLowerCase().trim().split(/[-_]/)[0];
  return VALID_LANGS.has(clean) ? (clean as SupportedNotificationLang) : 'es';
}

export function getClientActiveLanguage(): SupportedNotificationLang {
  if (typeof window === 'undefined') return 'es';
  try {
    const saved = localStorage.getItem('klozet_language');
    if (saved && VALID_LANGS.has(saved)) return saved as SupportedNotificationLang;
    const htmlLang = document.documentElement?.lang;
    if (htmlLang && VALID_LANGS.has(htmlLang)) return htmlLang as SupportedNotificationLang;
    const nav = navigator.language || (navigator as any).userLanguage;
    if (nav) return resolveNotificationLanguage(nav);
  } catch {}
  return 'es';
}

export interface ScheduledReminderTemplate {
  id: number;
  title: string;
  body: string;
  schedule: {
    hour: number;
    minute: number;
    weekday?: number; // 1 = Sunday ... 7 = Saturday (Capacitor / UNCalendar)
  };
  url: string;
}

/**
 * 6 distinct, punchy, Duolingo-inspired reminders per language.
 * Rules:
 * - Never repeat the same emoji across notifications (only 1 uses 👀).
 * - Short, natural, high-retention hooks (today's outfit, closet upload, save hours, Pro value).
 * - Zero fake features ("racha") and zero spammy phrasing.
 */
const SCHEDULED_REMINDERS_BY_LANG: Record<SupportedNotificationLang, ScheduledReminderTemplate[]> = {
  es: [
    {
      id: 1001,
      title: '👀 ¿Qué te pones hoy?',
      body: 'Añade tu outfit de hoy en 10 segundos y ahorra 2 horas esta semana.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: 'Tu armario te espera',
      body: 'Sube esa prenda nueva y descubre combinaciones listas con Kloe.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Ahorra 2 horas esta semana',
      body: 'Planifica tus looks en el calendario y sal mañana sin dudar.',
      schedule: { weekday: 2, hour: 20, minute: 0 }, // Lunes
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'Regresa pronto',
      body: 'Kloe tiene nuevas combinaciones listas con la ropa de tu armario.',
      schedule: { weekday: 4, hour: 20, minute: 0 }, // Miércoles
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Ahorra con Klozet Pro',
      body: 'Consigue el plan anual al mejor precio y desbloquea Kloe y calendario sin límites.',
      schedule: { weekday: 6, hour: 19, minute: 30 }, // Viernes
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Semana resuelta en 2 minutos',
      body: 'Deja listos tus outfits de la semana hoy y olvídate del espejo mañana.',
      schedule: { weekday: 1, hour: 20, minute: 0 }, // Domingo
      url: '/closet?tab=calendar',
    },
  ],
  en: [
    {
      id: 1001,
      title: '👀 What are you wearing today?',
      body: 'Add today’s outfit in 10 seconds and save 2 hours this week.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: 'Your closet is waiting',
      body: 'Upload your latest piece and see fresh outfit ideas with Kloe.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Save 2 hours this week',
      body: 'Plan your outfits in the calendar and head out effortlessly tomorrow.',
      schedule: { weekday: 2, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'Come back soon',
      body: 'Kloe has new outfit combinations ready from your own wardrobe.',
      schedule: { weekday: 4, hour: 20, minute: 0 },
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Save on Klozet Pro',
      body: 'Get the best value with the annual plan — unlimited Kloe & outfit calendar.',
      schedule: { weekday: 6, hour: 19, minute: 30 },
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Your week sorted in 2 minutes',
      body: 'Pick this week’s outfits tonight and skip the morning wardrobe stress.',
      schedule: { weekday: 1, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
  ],
  fr: [
    {
      id: 1001,
      title: '👀 Que portes-tu aujourd’hui ?',
      body: 'Ajoute ta tenue du jour en 10 secondes et gagne 2 heures cette semaine.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: 'Ton dressing t’attend',
      body: 'Ajoute ta dernière pièce et découvre de nouvelles tenues avec Kloe.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Gagne 2 heures cette semaine',
      body: 'Planifie tes tenues dans le calendrier et pars sans hésiter demain.',
      schedule: { weekday: 2, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'Reviens vite',
      body: 'Kloe a de nouvelles idées de looks prêtes avec tes propres vêtements.',
      schedule: { weekday: 4, hour: 20, minute: 0 },
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Économise avec Klozet Pro',
      body: 'Profite du meilleur tarif annuel : Kloe et calendrier en illimité.',
      schedule: { weekday: 6, hour: 19, minute: 30 },
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Ta semaine prête en 2 minutes',
      body: 'Prépare tes tenues ce soir et simplifie tes matins toute la semaine.',
      schedule: { weekday: 1, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
  ],
  de: [
    {
      id: 1001,
      title: '👀 Was ziehst du heute an?',
      body: 'Trag dein Outfit in 10 Sekunden ein und spare diese Woche 2 Stunden.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: 'Dein Kleiderschrank wartet',
      body: 'Lade dein neues Teil hoch und entdecke passende Looks mit Kloe.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Spare 2 Stunden diese Woche',
      body: 'Plane deine Outfits im Kalender und starte morgen ohne langes Überlegen.',
      schedule: { weekday: 2, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'Schau bald wieder vorbei',
      body: 'Kloe hat neue Kombinationen direkt aus deinem Kleiderschrank parat.',
      schedule: { weekday: 4, hour: 20, minute: 0 },
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Spare mit Klozet Pro',
      body: 'Hol dir das Jahresabo zum besten Preis — Kloe und Kalender ohne Limit.',
      schedule: { weekday: 6, hour: 19, minute: 30 },
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Woche geplant in 2 Minuten',
      body: 'Lege heute deine Outfits fest und spar dir morgen das Suchen.',
      schedule: { weekday: 1, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
  ],
  it: [
    {
      id: 1001,
      title: '👀 Cosa indossi oggi?',
      body: 'Aggiungi il tuo outfit in 10 secondi e risparmia 2 ore questa settimana.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: 'Il tuo armadio ti aspetta',
      body: 'Carica il tuo ultimo capo e scopri nuovi abbinamenti con Kloe.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Risparmia 2 ore questa settimana',
      body: 'Pianifica i tuoi look nel calendario ed esci domani senza dubbi.',
      schedule: { weekday: 2, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'Torna presto',
      body: 'Kloe ha nuove combinazioni pronte con i capi del tuo armadio.',
      schedule: { weekday: 4, hour: 20, minute: 0 },
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Risparmia con Klozet Pro',
      body: 'Attiva il piano annuale al miglior prezzo: Kloe e calendario senza limiti.',
      schedule: { weekday: 6, hour: 19, minute: 30 },
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Settimana pronta in 2 minuti',
      body: 'Scegli stasera i tuoi outfit e dimentica l’indecisione al mattino.',
      schedule: { weekday: 1, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
  ],
  pt: [
    {
      id: 1001,
      title: '👀 O que vais vestir hoje?',
      body: 'Adiciona o teu outfit em 10 segundos e poupa 2 horas esta semana.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: 'O teu armário está à espera',
      body: 'Carrega a tua nova peça e descobre combinações prontas com a Kloe.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Poupa 2 horas esta semana',
      body: 'Planeia os teus looks no calendário e sai amanhã sem hesitar.',
      schedule: { weekday: 2, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'Volta em breve',
      body: 'A Kloe tem novas combinações prontas com a roupa do teu armário.',
      schedule: { weekday: 4, hour: 20, minute: 0 },
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Poupa com o Klozet Pro',
      body: 'Garante o plano anual ao melhor preço com Kloe e calendário sem limites.',
      schedule: { weekday: 6, hour: 19, minute: 30 },
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Semana resolvida em 2 minutos',
      body: 'Deixa os teus outfits escolhidos hoje e ganha tempo todas as manhãs.',
      schedule: { weekday: 1, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
  ],
};

export function getScheduledRemindersForLanguage(lang?: string | null): ScheduledReminderTemplate[] {
  const code = resolveNotificationLanguage(lang);
  return SCHEDULED_REMINDERS_BY_LANG[code] || SCHEDULED_REMINDERS_BY_LANG.es;
}

export interface StreakNotificationCopy {
  protectEvening: { title: string; body: string };
  protectUrgent: { title: string; body: string };
  recoverMorning: { title: string; body: string };
  recoverEvening: { title: string; body: string };
}

export function getStreakNotificationCopy(
  lang: string | null | undefined,
  streakCount: number
): StreakNotificationCopy {
  const safeCount = Math.max(1, Math.floor(streakCount));
  const resolved = resolveNotificationLanguage(lang);

  switch (resolved) {
    case 'en':
      return {
        protectEvening: {
          title: `Keep your ${safeCount}-day streak alive`,
          body: 'Add today’s outfit in the calendar before midnight so you don’t lose it.',
        },
        protectUrgent: {
          title: 'Last call for your streak',
          body: `Only a few hours left. Add today’s look to save your ${safeCount}-day streak.`,
        },
        recoverMorning: {
          title: 'You can still recover your streak!',
          body: `Only one day passed. Add an outfit today and get your ${safeCount}-day streak right back.`,
        },
        recoverEvening: {
          title: 'Final chance to rescue your streak',
          body: `Add today’s outfit before midnight to recover your ${safeCount} days instantly.`,
        },
      };
    case 'fr':
      return {
        protectEvening: {
          title: `Protège ta série de ${safeCount} jours`,
          body: 'Ajoute ta tenue du jour au calendrier avant minuit pour la garder active.',
        },
        protectUrgent: {
          title: 'Dernier rappel pour ta série',
          body: `Plus que quelques heures. Ajoute ton look du jour pour sauver tes ${safeCount} jours.`,
        },
        recoverMorning: {
          title: 'Tu peux encore récupérer ta série !',
          body: `Un seul jour s’est écoulé. Ajoute une tenue aujourd’hui et récupère tes ${safeCount} jours d’un coup.`,
        },
        recoverEvening: {
          title: 'Dernière chance de sauver ta série',
          body: `Ajoute ton outfit aujourd’hui avant minuit pour récupérer tes ${safeCount} jours.`,
        },
      };
    case 'de':
      return {
        protectEvening: {
          title: `Halte deine ${safeCount}-Tage-Serie aktiv`,
          body: 'Füge heute dein Outfit im Kalender hinzu, bevor Mitternacht kommt.',
        },
        protectUrgent: {
          title: 'Letzte Chance für deine Serie',
          body: `Nur noch wenige Stunden. Trag dein heutiges Outfit ein und rette ${safeCount} Tage.`,
        },
        recoverMorning: {
          title: 'Du kannst deine Serie noch retten!',
          body: `Es ist nur ein Tag vergangen. Füge heute ein Outfit hinzu und hol dir deine ${safeCount} Tage direkt zurück.`,
        },
        recoverEvening: {
          title: 'Letzter Aufruf zur Serien-Rettung',
          body: `Trag heute noch dein Outfit ein, um deine ${safeCount} Tage sofort zurückzubekommen.`,
        },
      };
    case 'it':
      return {
        protectEvening: {
          title: `Non perdere la serie di ${safeCount} giorni`,
          body: 'Aggiungi il tuo outfit di oggi nel calendario prima di mezzanotte.',
        },
        protectUrgent: {
          title: 'Ultima chiamata per la tua serie',
          body: `Mancano poche ore. Aggiungi il look di oggi e salva i tuoi ${safeCount} giorni.`,
        },
        recoverMorning: {
          title: 'Puoi ancora recuperare la tua serie!',
          body: `È passato solo un giorno. Aggiungi un outfit oggi e recupera subito i tuoi ${safeCount} giorni.`,
        },
        recoverEvening: {
          title: 'Ultima occasione per salvare la serie',
          body: `Aggiungi il tuo outfit di oggi prima di mezzanotte e recupera ${safeCount} giorni.`,
        },
      };
    case 'pt':
      return {
        protectEvening: {
          title: `Mantém a tua série de ${safeCount} dias`,
          body: 'Adiciona o teu outfit de hoje no calendário antes da meia-noite.',
        },
        protectUrgent: {
          title: 'Última chamada para a tua série',
          body: `Faltam poucas horas. Adiciona o look de hoje e salva os teus ${safeCount} dias.`,
        },
        recoverMorning: {
          title: 'Ainda podes recuperar a tua série!',
          body: `Passou apenas um dia. Adiciona um outfit hoje e recupera os teus ${safeCount} dias de imediato.`,
        },
        recoverEvening: {
          title: 'Última oportunidade para recuperar a série',
          body: `Adiciona o teu outfit hoje antes da meia-noite e recupera ${safeCount} dias.`,
        },
      };
    case 'es':
    default:
      return {
        protectEvening: {
          title: `Tu racha de ${safeCount} ${safeCount === 1 ? 'día' : 'días'} corre peligro`,
          body: 'Añade tu outfit de hoy en el calendario antes de medianoche para mantenerla viva.',
        },
        protectUrgent: {
          title: 'Última llamada para tu racha',
          body: `Quedan pocas horas. Añade tu look de hoy y no pierdas tus ${safeCount} ${safeCount === 1 ? 'día' : 'días'}.`,
        },
        recoverMorning: {
          title: '¡Recupera tu racha hoy!',
          body: `Solo ha pasado un día. Añade un outfit hoy y recupera tus ${safeCount} ${safeCount === 1 ? 'día' : 'días'} del tirón.`,
        },
        recoverEvening: {
          title: 'Última oportunidad para recuperar tu racha',
          body: `Añade tu outfit de hoy antes de medianoche y rescata tus ${safeCount} ${safeCount === 1 ? 'día' : 'días'} al instante.`,
        },
      };
  }
}

export type ActivityNotificationKind =
  | 'like'
  | 'comment'
  | 'follow'
  | 'follow_request'
  | 'follow_accepted';

export function formatActivityNotificationCopy(
  lang: string | null | undefined,
  type: ActivityNotificationKind,
  senderName: string,
  commentContent?: string | null
): { title: string; message: string; justNow: string; fallbackActor: string } {
  const code = resolveNotificationLanguage(lang);
  const trimmed = (commentContent || '').trim().slice(0, 60);

  const map: Record<
    SupportedNotificationLang,
    {
      justNow: string;
      fallbackActor: string;
      likeTitle: string;
      likeBody: (name: string) => string;
      commentTitle: string;
      commentBody: (name: string, text: string) => string;
      followTitle: string;
      followBody: (name: string) => string;
      followReqTitle: string;
      followReqBody: (name: string) => string;
      followAccTitle: string;
      followAccBody: (name: string) => string;
    }
  > = {
    es: {
      justNow: 'Justo ahora',
      fallbackActor: 'Alguien',
      likeTitle: 'Nuevo me gusta',
      likeBody: (n) => `A ${n} le gustó tu publicación`,
      commentTitle: 'Nuevo comentario',
      commentBody: (n, c) => (c ? `${n} comentó: "${c}"` : `${n} comentó en tu publicación`),
      followTitle: 'Nuevo seguidor',
      followBody: (n) => `${n} comenzó a seguirte`,
      followReqTitle: 'Nueva solicitud',
      followReqBody: (n) => `${n} quiere seguirte`,
      followAccTitle: 'Solicitud aceptada',
      followAccBody: (n) => `${n} aceptó tu solicitud`,
    },
    en: {
      justNow: 'Just now',
      fallbackActor: 'Someone',
      likeTitle: 'New like',
      likeBody: (n) => `${n} liked your post`,
      commentTitle: 'New comment',
      commentBody: (n, c) => (c ? `${n} commented: "${c}"` : `${n} commented on your post`),
      followTitle: 'New follower',
      followBody: (n) => `${n} started following you`,
      followReqTitle: 'Follow request',
      followReqBody: (n) => `${n} requested to follow you`,
      followAccTitle: 'Request accepted',
      followAccBody: (n) => `${n} accepted your follow request`,
    },
    fr: {
      justNow: 'À l’instant',
      fallbackActor: 'Quelqu’un',
      likeTitle: 'Nouveau j’aime',
      likeBody: (n) => `${n} a aimé ta publication`,
      commentTitle: 'Nouveau commentaire',
      commentBody: (n, c) => (c ? `${n} a commenté : "${c}"` : `${n} a commenté ta publication`),
      followTitle: 'Nouvel abonné',
      followBody: (n) => `${n} te suit maintenant`,
      followReqTitle: 'Demande d’abonnement',
      followReqBody: (n) => `${n} souhaite te suivre`,
      followAccTitle: 'Demande acceptée',
      followAccBody: (n) => `${n} a accepté ta demande`,
    },
    de: {
      justNow: 'Gerade eben',
      fallbackActor: 'Jemand',
      likeTitle: 'Neues Gefällt mir',
      likeBody: (n) => `${n} gefällt dein Beitrag`,
      commentTitle: 'Neuer Kommentar',
      commentBody: (n, c) => (c ? `${n} hat kommentiert: "${c}"` : `${n} hat deinen Beitrag kommentiert`),
      followTitle: 'Neuer Follower',
      followBody: (n) => `${n} folgt dir jetzt`,
      followReqTitle: 'Folgeanfrage',
      followReqBody: (n) => `${n} möchte dir folgen`,
      followAccTitle: 'Anfrage angenommen',
      followAccBody: (n) => `${n} hat deine Anfrage angenommen`,
    },
    it: {
      justNow: 'Proprio ora',
      fallbackActor: 'Qualcuno',
      likeTitle: 'Nuovo Mi piace',
      likeBody: (n) => `A ${n} piace il tuo post`,
      commentTitle: 'Nuovo commento',
      commentBody: (n, c) => (c ? `${n} ha commentato: "${c}"` : `${n} ha commentato il tuo post`),
      followTitle: 'Nuovo follower',
      followBody: (n) => `${n} ha iniziato a seguirti`,
      followReqTitle: 'Richiesta di follow',
      followReqBody: (n) => `${n} vuole seguirti`,
      followAccTitle: 'Richiesta accettata',
      followAccBody: (n) => `${n} ha accettato la tua richiesta`,
    },
    pt: {
      justNow: 'Agora mesmo',
      fallbackActor: 'Alguém',
      likeTitle: 'Novo gosto',
      likeBody: (n) => `${n} gostou da tua publicação`,
      commentTitle: 'Novo comentário',
      commentBody: (n, c) => (c ? `${n} comentou: "${c}"` : `${n} comentou na tua publicação`),
      followTitle: 'Novo seguidor',
      followBody: (n) => `${n} começou a seguir-te`,
      followReqTitle: 'Pedido para seguir',
      followReqBody: (n) => `${n} quer seguir-te`,
      followAccTitle: 'Pedido aceite',
      followAccBody: (n) => `${n} aceitou o teu pedido`,
    },
  };

  const t = map[code];
  const actor = senderName || t.fallbackActor;

  if (type === 'like') return { title: t.likeTitle, message: t.likeBody(actor), justNow: t.justNow, fallbackActor: t.fallbackActor };
  if (type === 'comment') return { title: t.commentTitle, message: t.commentBody(actor, trimmed), justNow: t.justNow, fallbackActor: t.fallbackActor };
  if (type === 'follow_request') return { title: t.followReqTitle, message: t.followReqBody(actor), justNow: t.justNow, fallbackActor: t.fallbackActor };
  if (type === 'follow_accepted') return { title: t.followAccTitle, message: t.followAccBody(actor), justNow: t.justNow, fallbackActor: t.fallbackActor };
  return { title: t.followTitle, message: t.followBody(actor), justNow: t.justNow, fallbackActor: t.fallbackActor };
}

export interface NotificationUiCopy {
  pageTitle: string;
  popoverTitle: string;
  closeLabel: string;
  remindersSection: string;
  defaultSystemTitle: string;
  defaultFallbackBody: string;
  loadErrorTitle: string;
  loadErrorBody: string;
  retry: string;
  emptyTitle: string;
  emptyBody: string;
  exploreFeed: string;
  createLook: string;
  wantsToFollow: string;
  startedFollowing: string;
  acceptedFollow: string;
  likedPost: string;
  commentedPrefix: string;
  accept: string;
  reject: string;
  follow: string;
  following: string;
  requested: string;
  suggestions: {
    emptyWardrobe: { title: string; body: string };
    firstOutfit: { title: string; body: string };
    emptyCalendar: { title: string; body: string };
    useKloe: { title: string; body: string };
    completeProfile: { title: string; body: string };
  };
}

const UI_COPY_BY_LANG: Record<SupportedNotificationLang, NotificationUiCopy> = {
  es: {
    pageTitle: 'Actividad',
    popoverTitle: 'Notificaciones',
    closeLabel: 'Cerrar notificaciones',
    remindersSection: 'Recordatorios',
    defaultSystemTitle: 'Klozet',
    defaultFallbackBody: 'Tienes nueva actividad en Klozet',
    loadErrorTitle: 'No se pudo cargar la actividad',
    loadErrorBody: 'Comprueba tu conexión e inténtalo de nuevo.',
    retry: 'Reintentar',
    emptyTitle: 'Sin notificaciones todavía',
    emptyBody: 'Cuando alguien te siga, comente o dé me gusta a tus looks, aparecerá aquí.',
    exploreFeed: 'Explorar feed',
    createLook: 'Crear look',
    wantsToFollow: ' quiere seguirte.',
    startedFollowing: ' comenzó a seguirte.',
    acceptedFollow: ' aceptó tu solicitud.',
    likedPost: ' le gustó tu publicación.',
    commentedPrefix: ' comentó:',
    accept: 'Aceptar',
    reject: 'Rechazar',
    follow: 'Seguir',
    following: 'Siguiendo',
    requested: 'Solicitado',
    suggestions: {
      emptyWardrobe: {
        title: 'Tu armario te espera',
        body: 'Sube tus prendas favoritas para empezar a crear combinaciones.',
      },
      firstOutfit: {
        title: 'Crea tu primer look',
        body: 'Ya tienes prendas guardadas. Combínalas en el lienzo.',
      },
      emptyCalendar: {
        title: 'Añade tu outfit de hoy',
        body: 'Aún no tienes look elegido para hoy en el calendario.',
      },
      useKloe: {
        title: '¿Dudas con qué ponerte?',
        body: 'Pide a Kloe una combinación lista con tu propia ropa.',
      },
      completeProfile: {
        title: 'Completa tu perfil',
        body: 'Añade tu foto y nombre para que te reconozcan en la comunidad.',
      },
    },
  },
  en: {
    pageTitle: 'Activity',
    popoverTitle: 'Notifications',
    closeLabel: 'Close notifications',
    remindersSection: 'Reminders',
    defaultSystemTitle: 'Klozet',
    defaultFallbackBody: 'You have new activity on Klozet',
    loadErrorTitle: 'Could not load activity',
    loadErrorBody: 'Check your connection and try again.',
    retry: 'Retry',
    emptyTitle: 'No notifications yet',
    emptyBody: 'When someone follows you, comments, or likes your looks, it will show up here.',
    exploreFeed: 'Explore feed',
    createLook: 'Create look',
    wantsToFollow: ' requested to follow you.',
    startedFollowing: ' started following you.',
    acceptedFollow: ' accepted your request.',
    likedPost: ' liked your post.',
    commentedPrefix: ' commented:',
    accept: 'Accept',
    reject: 'Decline',
    follow: 'Follow',
    following: 'Following',
    requested: 'Requested',
    suggestions: {
      emptyWardrobe: {
        title: 'Your closet is waiting',
        body: 'Upload your favorite pieces to start building outfits.',
      },
      firstOutfit: {
        title: 'Create your first look',
        body: 'You already have pieces saved. Combine them on the canvas.',
      },
      emptyCalendar: {
        title: 'Add today’s outfit',
        body: 'You haven’t picked an outfit for today in your calendar yet.',
      },
      useKloe: {
        title: 'Not sure what to wear?',
        body: 'Ask Kloe for a ready-to-wear outfit using your own clothes.',
      },
      completeProfile: {
        title: 'Complete your profile',
        body: 'Add your photo and name so people can recognize you.',
      },
    },
  },
  fr: {
    pageTitle: 'Activité',
    popoverTitle: 'Notifications',
    closeLabel: 'Fermer les notifications',
    remindersSection: 'Rappels',
    defaultSystemTitle: 'Klozet',
    defaultFallbackBody: 'Tu as une nouvelle activité sur Klozet',
    loadErrorTitle: 'Impossible de charger l’activité',
    loadErrorBody: 'Vérifie ta connexion et réessaie.',
    retry: 'Réessayer',
    emptyTitle: 'Aucune notification',
    emptyBody: 'Lorsque quelqu’un te suit, commente ou aime tes looks, cela apparaîtra ici.',
    exploreFeed: 'Explorer le feed',
    createLook: 'Créer un look',
    wantsToFollow: ' souhaite te suivre.',
    startedFollowing: ' te suit maintenant.',
    acceptedFollow: ' a accepté ta demande.',
    likedPost: ' a aimé ta publication.',
    commentedPrefix: ' a commenté :',
    accept: 'Accepter',
    reject: 'Refuser',
    follow: 'Suivre',
    following: 'Abonné',
    requested: 'Demandé',
    suggestions: {
      emptyWardrobe: {
        title: 'Ton dressing t’attend',
        body: 'Ajoute tes pièces préférées pour commencer à créer des tenues.',
      },
      firstOutfit: {
        title: 'Crée ton premier look',
        body: 'Tu as déjà des vêtements enregistrés. Assemble-les maintenant.',
      },
      emptyCalendar: {
        title: 'Ajoute ta tenue du jour',
        body: 'Tu n’as pas encore choisi de tenue pour aujourd’hui.',
      },
      useKloe: {
        title: 'Besoin d’inspiration ?',
        body: 'Demande à Kloe une tenue prête avec tes propres vêtements.',
      },
      completeProfile: {
        title: 'Complète ton profil',
        body: 'Ajoute une photo et ton nom pour être reconnu par la communauté.',
      },
    },
  },
  de: {
    pageTitle: 'Aktivität',
    popoverTitle: 'Benachrichtigungen',
    closeLabel: 'Benachrichtigungen schließen',
    remindersSection: 'Erinnerungen',
    defaultSystemTitle: 'Klozet',
    defaultFallbackBody: 'Du hast neue Aktivität in Klozet',
    loadErrorTitle: 'Aktivität konnte nicht geladen werden',
    loadErrorBody: 'Prüfe deine Verbindung und versuche es erneut.',
    retry: 'Erneut versuchen',
    emptyTitle: 'Noch keine Benachrichtigungen',
    emptyBody: 'Wenn dir jemand folgt, kommentiert oder deine Looks mag, erscheint es hier.',
    exploreFeed: 'Feed entdecken',
    createLook: 'Look erstellen',
    wantsToFollow: ' möchte dir folgen.',
    startedFollowing: ' folgt dir jetzt.',
    acceptedFollow: ' hat deine Anfrage angenommen.',
    likedPost: ' gefällt dein Beitrag.',
    commentedPrefix: ' hat kommentiert:',
    accept: 'Annehmen',
    reject: 'Ablehnen',
    follow: 'Folgen',
    following: 'Folge ich',
    requested: 'Angefragt',
    suggestions: {
      emptyWardrobe: {
        title: 'Dein Kleiderschrank wartet',
        body: 'Lade deine Lieblingsteile hoch und erstelle erste Outfits.',
      },
      firstOutfit: {
        title: 'Erstelle deinen ersten Look',
        body: 'Du hast bereits Kleidung gespeichert. Kombiniere sie jetzt.',
      },
      emptyCalendar: {
        title: 'Trag dein heutiges Outfit ein',
        body: 'Für heute ist noch kein Look in deinem Kalender geplant.',
      },
      useKloe: {
        title: 'Unsicher, was du anziehen sollst?',
        body: 'Lass Kloe ein passendes Outfit aus deinem Schrank zusammenstellen.',
      },
      completeProfile: {
        title: 'Profil vervollständigen',
        body: 'Füge ein Foto und deinen Namen hinzu, damit man dich erkennt.',
      },
    },
  },
  it: {
    pageTitle: 'Attività',
    popoverTitle: 'Notifiche',
    closeLabel: 'Chiudi notifiche',
    remindersSection: 'Promemoria',
    defaultSystemTitle: 'Klozet',
    defaultFallbackBody: 'Hai una nuova attività su Klozet',
    loadErrorTitle: 'Impossibile caricare l’attività',
    loadErrorBody: 'Controlla la connessione e riprova.',
    retry: 'Riprova',
    emptyTitle: 'Nessuna notifica',
    emptyBody: 'Quando qualcuno ti segue, commenta o mette Mi piace ai tuoi look, apparirà qui.',
    exploreFeed: 'Esplora feed',
    createLook: 'Crea look',
    wantsToFollow: ' vuole seguirti.',
    startedFollowing: ' ha iniziato a seguirti.',
    acceptedFollow: ' ha accettato la tua richiesta.',
    likedPost: ' piace il tuo post.',
    commentedPrefix: ' ha commentato:',
    accept: 'Accetta',
    reject: 'Rifiuta',
    follow: 'Segui',
    following: 'Seguito',
    requested: 'Richiesto',
    suggestions: {
      emptyWardrobe: {
        title: 'Il tuo armadio ti aspetta',
        body: 'Carica i tuoi capi preferiti per iniziare a creare abbinamenti.',
      },
      firstOutfit: {
        title: 'Crea il tuo primo look',
        body: 'Hai già capi salvati. Abbinali ora sulla tela.',
      },
      emptyCalendar: {
        title: 'Aggiungi l’outfit di oggi',
        body: 'Non hai ancora scelto un look per oggi nel calendario.',
      },
      useKloe: {
        title: 'Indeciso su cosa mettere?',
        body: 'Chiedi a Kloe un outfit pronto con i tuoi vestiti.',
      },
      completeProfile: {
        title: 'Completa il profilo',
        body: 'Aggiungi foto e nome per farti riconoscere nella community.',
      },
    },
  },
  pt: {
    pageTitle: 'Atividade',
    popoverTitle: 'Notificações',
    closeLabel: 'Fechar notificações',
    remindersSection: 'Lembretes',
    defaultSystemTitle: 'Klozet',
    defaultFallbackBody: 'Tens nova atividade no Klozet',
    loadErrorTitle: 'Não foi possível carregar a atividade',
    loadErrorBody: 'Verifica a tua ligação e tenta novamente.',
    retry: 'Tentar novamente',
    emptyTitle: 'Ainda sem notificações',
    emptyBody: 'Quando alguém te seguir, comentar ou gostar dos teus looks, aparece aqui.',
    exploreFeed: 'Explorar feed',
    createLook: 'Criar look',
    wantsToFollow: ' quer seguir-te.',
    startedFollowing: ' começou a seguir-te.',
    acceptedFollow: ' aceitou o teu pedido.',
    likedPost: ' gostou da tua publicação.',
    commentedPrefix: ' comentou:',
    accept: 'Aceitar',
    reject: 'Recusar',
    follow: 'Seguir',
    following: 'A seguir',
    requested: 'Pedido enviado',
    suggestions: {
      emptyWardrobe: {
        title: 'O teu armário está à espera',
        body: 'Carrega as tuas peças favoritas para começar a criar combinações.',
      },
      firstOutfit: {
        title: 'Cria o teu primeiro look',
        body: 'Já tens peças guardadas. Combina-as agora na tela.',
      },
      emptyCalendar: {
        title: 'Adiciona o teu outfit de hoje',
        body: 'Ainda não escolheste um look para hoje no calendário.',
      },
      useKloe: {
        title: 'Sem ideias do que vestir?',
        body: 'Pede à Kloe uma combinação pronta com a tua roupa.',
      },
      completeProfile: {
        title: 'Completa o teu perfil',
        body: 'Adiciona foto e nome para te reconhecerem na comunidade.',
      },
    },
  },
};

export function getNotificationUiCopy(lang?: string | null): NotificationUiCopy {
  return UI_COPY_BY_LANG[resolveNotificationLanguage(lang)];
}

export function formatRelativeTime(dateString: string, lang?: string | null): string {
  const code = resolveNotificationLanguage(lang);
  const time = new Date(dateString).getTime();
  const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000));

  const labels: Record<
    SupportedNotificationLang,
    { now: string; m: [string, string]; h: [string, string]; d: [string, string]; mo: [string, string]; y: [string, string]; fmt: (n: number, unit: string) => string }
  > = {
    es: { now: 'Justo ahora', m: ['min', 'min'], h: ['h', 'h'], d: ['día', 'días'], mo: ['mes', 'meses'], y: ['año', 'años'], fmt: (n, u) => `hace ${n} ${u}` },
    en: { now: 'Just now', m: ['m', 'm'], h: ['h', 'h'], d: ['d', 'd'], mo: ['mo', 'mo'], y: ['y', 'y'], fmt: (n, u) => `${n}${u} ago` },
    fr: { now: 'À l’instant', m: ['min', 'min'], h: ['h', 'h'], d: ['j', 'j'], mo: ['mois', 'mois'], y: ['an', 'ans'], fmt: (n, u) => `il y a ${n} ${u}` },
    de: { now: 'Gerade eben', m: ['Min.', 'Min.'], h: ['Std.', 'Std.'], d: ['T.', 'T.'], mo: ['Mon.', 'Mon.'], y: ['J.', 'J.'], fmt: (n, u) => `vor ${n} ${u}` },
    it: { now: 'Proprio ora', m: ['min', 'min'], h: ['h', 'h'], d: ['g', 'g'], mo: ['mesi', 'mesi'], y: ['a', 'a'], fmt: (n, u) => `${n} ${u} fa` },
    pt: { now: 'Agora mesmo', m: ['min', 'min'], h: ['h', 'h'], d: ['d', 'd'], mo: ['mês', 'meses'], y: ['ano', 'anos'], fmt: (n, u) => `há ${n} ${u}` },
  };

  const l = labels[code];
  if (diffSec < 60) return l.now;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return l.fmt(mins, mins === 1 ? l.m[0] : l.m[1]);
  const hours = Math.floor(mins / 60);
  if (hours < 24) return l.fmt(hours, hours === 1 ? l.h[0] : l.h[1]);
  const days = Math.floor(hours / 24);
  if (days < 30) return l.fmt(days, days === 1 ? l.d[0] : l.d[1]);
  const months = Math.floor(days / 30);
  if (months < 12) return l.fmt(months, months === 1 ? l.mo[0] : l.mo[1]);
  const years = Math.floor(days / 365);
  return l.fmt(years, years === 1 ? l.y[0] : l.y[1]);
}
