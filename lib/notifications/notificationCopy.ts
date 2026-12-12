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
  protectAfternoon: { title: string; body: string };
  protectEvening: { title: string; body: string };
  protectLastCall: { title: string; body: string };
  recoverMorning: { title: string; body: string };
  recoverAfternoon: { title: string; body: string };
  recoverLastCall: { title: string; body: string };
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
        protectAfternoon: {
          title: '💔 Don’t leave Kloe hanging…',
          body: `Your ${safeCount}-day streak is shaking 🥺 Please add today’s outfit, even if you stayed home!`,
        },
        protectEvening: {
          title: '😭 Kloe’s heart is breaking',
          body: `Please don’t let your ${safeCount}-day streak die 💔 Add today’s look in 5 seconds!`,
        },
        protectLastCall: {
          title: '🚨 Please save your streak before midnight! 💔',
          body: `Your ${safeCount}-day flame is about to go out 😭 Open Klozet and add today’s outfit!`,
        },
        recoverMorning: {
          title: '💔 I’ll give you your streak back if you add an outfit today',
          body: `We missed you yesterday 🥺 You have 24 extra hours — add today’s outfit to recover your ${safeCount} days!`,
        },
        recoverAfternoon: {
          title: '🥺 Kloe kept your flame alive 24h longer!',
          body: `I’ll return your ${safeCount}-day streak if you add an outfit today 💔 Don’t let it fade!`,
        },
        recoverLastCall: {
          title: '😭 Final hours of extra life! 💔',
          body: `Please add today’s outfit before midnight and I’ll restore your ${safeCount}-day streak right away!`,
        },
      };
    case 'fr':
      return {
        protectAfternoon: {
          title: '💔 Ne laisse pas Kloe comme ça…',
          body: `Ta série de ${safeCount} jours tremble 🥺 S’il te plaît, ajoute ta tenue du jour même si tu restes chez toi !`,
        },
        protectEvening: {
          title: '😭 Kloe a le cœur brisé',
          body: `Tu ne vas quand même pas laisser mourir tes ${safeCount} jours ? 💔 Ajoute un outfit aujourd’hui !`,
        },
        protectLastCall: {
          title: '🚨 S’il te plaît, sauve ta série ! 💔',
          body: `Ta flamme de ${safeCount} jours s’éteint à minuit 😭 Ajoute ton look du jour vite !`,
        },
        recoverMorning: {
          title: '💔 Je te rends ta série si tu ajoutes un outfit aujourd’hui',
          body: `Tu nous as manqué hier 🥺 Tu as 24h en plus : ajoute un outfit aujourd’hui et récupère tes ${safeCount} jours !`,
        },
        recoverAfternoon: {
          title: '🥺 Kloe garde ta flamme en vie 24h de plus !',
          body: `Je te redonnerai ta série de ${safeCount} jours si tu ajoutes une tenue aujourd’hui 💔`,
        },
        recoverLastCall: {
          title: '😭 Dernières heures de vie bonus ! 💔',
          body: `S’il te plaît, ajoute ton outfit avant minuit et je te rends tes ${safeCount} jours tout de suite !`,
        },
      };
    case 'de':
      return {
        protectAfternoon: {
          title: '💔 Lass Kloe nicht allein…',
          body: `Deine ${safeCount}-Tage-Serie wackelt 🥺 Bitte füge heute ein Outfit hinzu, auch wenn du zuhause bleibst!`,
        },
        protectEvening: {
          title: '😭 Kloes Herz zerbricht',
          body: `Willst du deine ${safeCount} Tage wirklich aufgeben? 💔 Trag dein heutiges Outfit in 5 Sekunden ein!`,
        },
        protectLastCall: {
          title: '🚨 Bitte rette deine Serie vor Mitternacht! 💔',
          body: `Deine ${safeCount}-Tage-Flamme erlischt bald 😭 Füge jetzt schnell dein Outfit hinzu!`,
        },
        recoverMorning: {
          title: '💔 Ich gebe dir deine Serie zurück, wenn du heute ein Outfit einträgst',
          body: `Wir haben dich gestern vermisst 🥺 Du hast 24 Stunden extra: füge heute ein Outfit hinzu und rette ${safeCount} Tage!`,
        },
        recoverAfternoon: {
          title: '🥺 Kloe hält deine Flamme 24h extra am Leben!',
          body: `Trag heute ein Outfit ein und ich gebe dir deine ${safeCount}-Tage-Serie sofort zurück 💔`,
        },
        recoverLastCall: {
          title: '😭 Letzte Stunden Extrazeit! 💔',
          body: `Bitte füge dein Outfit vor Mitternacht hinzu und bekomm deine ${safeCount} Tage direkt zurück!`,
        },
      };
    case 'it':
      return {
        protectAfternoon: {
          title: '💔 Non lasciare Kloe così…',
          body: `La tua serie di ${safeCount} giorni trema 🥺 Ti prego, aggiungi l’outfit di oggi anche se resti a casa!`,
        },
        protectEvening: {
          title: '😭 Kloe ha il cuore spezzato',
          body: `Davvero lascerai morire i tuoi ${safeCount} giorni? 💔 Aggiungi un look oggi in 5 secondi!`,
        },
        protectLastCall: {
          title: '🚨 Ti prego, salva la tua serie! 💔',
          body: `A mezzanotte la tua fiamma di ${safeCount} giorni si spegne 😭 Aggiungi il tuo outfit ora!`,
        },
        recoverMorning: {
          title: '💔 Ti ridò la tua serie se aggiungi un outfit oggi',
          body: `Ieri ci sei mancato 🥺 Hai 24 ore extra: aggiungi un outfit oggi e recupera i tuoi ${safeCount} giorni!`,
        },
        recoverAfternoon: {
          title: '🥺 Kloe tiene viva la tua fiamma per 24h extra!',
          body: `Ti restituirò la tua serie di ${safeCount} giorni se aggiungi un outfit oggi 💔`,
        },
        recoverLastCall: {
          title: '😭 Ultime ore di vita extra! 💔',
          body: `Ti prego, aggiungi l’outfit di oggi prima di mezzanotte e riavrai subito i tuoi ${safeCount} giorni!`,
        },
      };
    case 'pt':
      return {
        protectAfternoon: {
          title: '💔 Não deixes a Kloe assim…',
          body: `A tua série de ${safeCount} dias está por um fio 🥺 Por favor, adiciona o outfit de hoje mesmo em casa!`,
        },
        protectEvening: {
          title: '😭 A Kloe está de coração partido',
          body: `Vais mesmo deixar morrer os teus ${safeCount} dias? 💔 Adiciona o teu look hoje em 5 segundos!`,
        },
        protectLastCall: {
          title: '🚨 Por favor, salva a tua série! 💔',
          body: `À meia-noite apaga-se a tua chama de ${safeCount} dias 😭 Entra já e adiciona o outfit de hoje!`,
        },
        recoverMorning: {
          title: '💔 Devolvo-te a tua série se adicionares um outfit hoje',
          body: `Sentimos a tua falta ontem 🥺 Tens 24h extra: adiciona um outfit hoje e recupera os teus ${safeCount} dias!`,
        },
        recoverAfternoon: {
          title: '🥺 A Kloe guardou a tua chama por mais 24h!',
          body: `Vou devolver-te a tua série de ${safeCount} dias se adicionares um outfit hoje 💔`,
        },
        recoverLastCall: {
          title: '😭 Últimas horas de vida extra! 💔',
          body: `Por favor, adiciona o outfit de hoje antes da meia-noite e devolvo-te os teus ${safeCount} dias!`,
        },
      };
    case 'es':
    default:
      return {
        protectAfternoon: {
          title: '💔 ¡No dejes a Kloe así…!',
          body: `Tu racha de ${safeCount} ${safeCount === 1 ? 'día' : 'días'} está temblando 🥺 Por dios, añade tu outfit de hoy aunque no hayas salido`,
        },
        protectEvening: {
          title: '😭 Kloe tiene el corazón roto',
          body: `¿De verdad vas a dejar morir tus ${safeCount} ${safeCount === 1 ? 'día' : 'días'} de racha? 💔 Por dios, añade tu outfit de hoy, solo son 5 segundos`,
        },
        protectLastCall: {
          title: '🚨 ¡Por dios, no pierdas tu racha! 💔',
          body: `A medianoche se apaga tu llama de ${safeCount} ${safeCount === 1 ? 'día' : 'días'} 😭 Entra ya y añade tu outfit de hoy`,
        },
        recoverMorning: {
          title: '💔 Te devolveré tu racha si añades un outfit hoy',
          body: `Ayer te echamos de menos 🥺 Tienes 24 horas extra: añade un outfit hoy y recupera tus ${safeCount} ${safeCount === 1 ? 'día' : 'días'} del tirón`,
        },
        recoverAfternoon: {
          title: '🥺 ¡Kloe te aguanta la llama 24h extra!',
          body: `Te devolveré tu racha de ${safeCount} ${safeCount === 1 ? 'día' : 'días'} si añades tu outfit hoy 💔 No la dejes morir del todo`,
        },
        recoverLastCall: {
          title: '😭 ¡Últimas horas de vida extra! 💔',
          body: `Por dios, añade tu outfit de hoy antes de medianoche y te devuelvo tus ${safeCount} ${safeCount === 1 ? 'día' : 'días'} de racha`,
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
