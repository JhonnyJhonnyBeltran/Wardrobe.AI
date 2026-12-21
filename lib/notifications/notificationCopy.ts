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
 * 6 distinct, punchy reminders per language tuned for iOS lock-screen readability.
 */
const SCHEDULED_REMINDERS_BY_LANG: Record<SupportedNotificationLang, ScheduledReminderTemplate[]> = {
  es: [
    {
      id: 1001,
      title: '👀 ¿Qué look toca hoy?',
      body: 'Guarda tu outfit en 10 segundos y no vuelvas a pensar qué ponerte.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: '¿Estrenando prenda?',
      body: 'Hazle una foto y súbela en menos de un minuto.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Duerme más por la mañana',
      body: 'Deja tu outfit de mañana listo en el calendario y gánale 10 minutos al despertador.',
      schedule: { weekday: 2, hour: 20, minute: 0 }, // Lunes
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'Kloe tiene una idea para ti',
      body: 'Hay combinaciones en tu armario que todavía no has probado. Échales un ojo.',
      schedule: { weekday: 4, hour: 20, minute: 0 }, // Miércoles
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Desbloquea tu armario sin límites',
      body: 'Pásate al plan anual de Klozet Pro: Kloe ilimitada y calendario completo al mejor precio.',
      schedule: { weekday: 6, hour: 19, minute: 30 }, // Viernes
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Tu semana resuelta en 2 minutos',
      body: 'Elige tus looks de lunes a viernes hoy y olvídate del espejo toda la semana.',
      schedule: { weekday: 1, hour: 20, minute: 0 }, // Domingo
      url: '/closet?tab=calendar',
    },
  ],
  en: [
    {
      id: 1001,
      title: '👀 What’s today’s look?',
      body: 'Save your outfit in 10 seconds and stop overthinking what to wear.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: 'Got something new?',
      body: 'Snap a photo and upload it in under a minute.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Sleep in tomorrow',
      body: 'Pick tomorrow’s outfit in the calendar and win 10 extra minutes in the morning.',
      schedule: { weekday: 2, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'Kloe has an idea for you',
      body: 'There are combos in your closet you haven’t tried yet. Take a look.',
      schedule: { weekday: 4, hour: 20, minute: 0 },
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Unlock your closet with no limits',
      body: 'Upgrade to Klozet Pro annual: unlimited Kloe and full calendar at the best price.',
      schedule: { weekday: 6, hour: 19, minute: 30 },
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Your week sorted in 2 minutes',
      body: 'Pick your Monday–Friday looks tonight and skip the mirror stress all week.',
      schedule: { weekday: 1, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
  ],
  fr: [
    {
      id: 1001,
      title: '👀 Quel look aujourd’hui ?',
      body: 'Enregistre ta tenue en 10 secondes et ne réfléchis plus à quoi porter.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: 'Une nouvelle pièce ?',
      body: 'Prends-la en photo et ajoute-la en moins d’une minute.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Dors plus longtemps demain',
      body: 'Prépare ta tenue de demain dans le calendrier et gagne 10 minutes le matin.',
      schedule: { weekday: 2, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'Kloe a une idée pour toi',
      body: 'Il y a des combos dans ton dressing que tu n’as pas encore essayés. Jette un œil.',
      schedule: { weekday: 4, hour: 20, minute: 0 },
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Débloque ton dressing sans limites',
      body: 'Passe à Klozet Pro annuel : Kloe illimitée et calendrier complet au meilleur prix.',
      schedule: { weekday: 6, hour: 19, minute: 30 },
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Ta semaine prête en 2 minutes',
      body: 'Choisis tes looks du lundi au vendredi ce soir et oublie le miroir toute la semaine.',
      schedule: { weekday: 1, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
  ],
  de: [
    {
      id: 1001,
      title: '👀 Welcher Look heute?',
      body: 'Speichere dein Outfit in 10 Sekunden und grüble nie wieder vor dem Schrank.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: 'Ein neues Teil?',
      body: 'Mach kurz ein Foto und lade es in unter einer Minute hoch.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Morgens länger schlafen',
      body: 'Leg dein Outfit für morgen im Kalender fest und gewinne 10 Minuten am Morgen.',
      schedule: { weekday: 2, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'Kloe hat eine Idee für dich',
      body: 'In deinem Schrank stecken Kombis, die du noch nie probiert hast. Schau mal rein.',
      schedule: { weekday: 4, hour: 20, minute: 0 },
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Dein Schrank ohne Limits',
      body: 'Wechsle zum Klozet Pro Jahresabo: Kloe unbegrenzt und voller Kalender zum Bestpreis.',
      schedule: { weekday: 6, hour: 19, minute: 30 },
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Deine Woche fertig in 2 Minuten',
      body: 'Wähle heute deine Looks für Montag bis Freitag und spar dir die ganze Woche Stress.',
      schedule: { weekday: 1, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
  ],
  it: [
    {
      id: 1001,
      title: '👀 Che look oggi?',
      body: 'Salva il tuo outfit in 10 secondi e smetti di pensare a cosa mettere.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: 'Capo nuovo?',
      body: 'Scatta una foto e caricalo in meno di un minuto.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Dormi di più domani mattina',
      body: 'Prepara il look di domani nel calendario e guadagna 10 minuti sulla sveglia.',
      schedule: { weekday: 2, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'Kloe ha un’idea per te',
      body: 'Ci sono abbinamenti nel tuo armadio che non hai ancora provato. Dai un’occhiata.',
      schedule: { weekday: 4, hour: 20, minute: 0 },
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Sblocca il tuo armadio senza limiti',
      body: 'Passa al piano annuale Klozet Pro: Kloe illimitata e calendario completo al miglior prezzo.',
      schedule: { weekday: 6, hour: 19, minute: 30 },
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Settimana pronta in 2 minuti',
      body: 'Scegli oggi i look da lunedì a venerdì e dimentica lo specchio tutta la settimana.',
      schedule: { weekday: 1, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
  ],
  pt: [
    {
      id: 1001,
      title: '👀 Que look hoje?',
      body: 'Guarda o teu outfit em 10 segundos e deixa de pensar no que vestir.',
      schedule: { hour: 8, minute: 30 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1002,
      title: 'A estrear peça nova?',
      body: 'Tira-lhe uma foto e carrega-a em menos de um minuto.',
      schedule: { hour: 14, minute: 30 },
      url: '/closet',
    },
    {
      id: 1003,
      title: 'Dorme mais de manhã',
      body: 'Deixa o outfit de amanhã pronto no calendário e ganha 10 minutos ao despertador.',
      schedule: { weekday: 2, hour: 20, minute: 0 },
      url: '/closet?tab=calendar',
    },
    {
      id: 1004,
      title: 'A Kloe tem uma ideia para ti',
      body: 'Há combinações no teu armário que ainda não experimentaste. Dá uma vista de olhos.',
      schedule: { weekday: 4, hour: 20, minute: 0 },
      url: '/closet/kloe',
    },
    {
      id: 1005,
      title: 'Desbloqueia o teu armário sem limites',
      body: 'Passa para o plano anual Klozet Pro: Kloe ilimitada e calendário completo ao melhor preço.',
      schedule: { weekday: 6, hour: 19, minute: 30 },
      url: '/premium',
    },
    {
      id: 1006,
      title: 'Semana resolvida em 2 minutos',
      body: 'Escolhe hoje os teus looks de segunda a sexta e esquece o espelho toda a semana.',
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
          title: `Your ${safeCount}-day streak is watching 👀`,
          body: 'Upload today’s outfit and save your streak.',
        },
        protectEvening: {
          title: 'Kloe is getting nervous…',
          body: `Your ${safeCount}-day streak is hanging by a thread. Add today’s outfit before dinner.`,
        },
        protectLastCall: {
          title: 'Last call before midnight 🚨',
          body: `Your ${safeCount}-day flame is about to go out. Pop in for 5 seconds and save it now.`,
        },
        recoverMorning: {
          title: 'Kloe kept your flame alive 24h longer 💔',
          body: `Yesterday slipped away, but you’re still in time: add today’s outfit to recover your ${safeCount} days.`,
        },
        recoverAfternoon: {
          title: `You can still save your ${safeCount} days`,
          body: 'You have a few extra hours left. Add today’s look and your streak comes right back.',
        },
        recoverLastCall: {
          title: '3 hours left to recover your streak',
          body: `Add today’s outfit before 00:00 or your ${safeCount} days reset to zero.`,
        },
      };
    case 'fr':
      return {
        protectAfternoon: {
          title: `Ta série de ${safeCount} ${safeCount === 1 ? 'jour' : 'jours'} te regarde 👀`,
          body: 'Ajoute ta tenue du jour et sauve ta série.',
        },
        protectEvening: {
          title: 'Kloe commence à stresser…',
          body: `Tes ${safeCount} ${safeCount === 1 ? 'jour' : 'jours'} ne tiennent plus qu’à un fil. Ajoute ton look avant le dîner.`,
        },
        protectLastCall: {
          title: 'Dernier appel avant minuit 🚨',
          body: `Ta flamme de ${safeCount} ${safeCount === 1 ? 'jour' : 'jours'} va bientôt s’éteindre. Entre 5 secondes et sauve-la.`,
        },
        recoverMorning: {
          title: 'Kloe a gardé ta flamme 24h de plus 💔',
          body: `Hier t’a échappé, mais il est encore temps : ajoute ton outfit aujourd’hui pour récupérer tes ${safeCount} ${safeCount === 1 ? 'jour' : 'jours'}.`,
        },
        recoverAfternoon: {
          title: `Tu peux encore sauver tes ${safeCount} ${safeCount === 1 ? 'jour' : 'jours'}`,
          body: 'Il te reste quelques heures bonus. Ajoute ton look du jour et ta série revient intacte.',
        },
        recoverLastCall: {
          title: 'Plus que 3 heures pour sauver ta série',
          body: `Ajoute ta tenue avant 00h00 ou tes ${safeCount} ${safeCount === 1 ? 'jour' : 'jours'} repartiront à zéro.`,
        },
      };
    case 'de':
      return {
        protectAfternoon: {
          title: `Deine ${safeCount}-Tage-Serie schaut dich an 👀`,
          body: 'Lade dein heutiges Outfit hoch und rette deine Serie.',
        },
        protectEvening: {
          title: 'Kloe wird langsam nervös…',
          body: `Deine ${safeCount} Tage hängen am seidenen Faden. Trag dein Outfit noch vor dem Abendessen ein.`,
        },
        protectLastCall: {
          title: 'Letzter Aufruf vor Mitternacht 🚨',
          body: `Deine ${safeCount}-Tage-Flamme erlischt gleich. 5 Sekunden reichen, um sie jetzt zu retten.`,
        },
        recoverMorning: {
          title: 'Kloe hält deine Flamme 24h länger am Leben 💔',
          body: `Gestern verpasst, aber noch nicht zu spät: trag heute dein Outfit ein und hol dir deine ${safeCount} Tage zurück.`,
        },
        recoverAfternoon: {
          title: `Du kannst deine ${safeCount} Tage noch retten`,
          body: 'Ein paar Extrastunden bleiben noch. Füge dein heutiges Outfit hinzu und die Serie ist zurück.',
        },
        recoverLastCall: {
          title: 'Noch 3 Stunden für deine Serie',
          body: `Trag dein Outfit vor 00:00 Uhr ein, sonst fallen deine ${safeCount} Tage auf Null.`,
        },
      };
    case 'it':
      return {
        protectAfternoon: {
          title: `La tua serie di ${safeCount} ${safeCount === 1 ? 'giorno' : 'giorni'} ti guarda 👀`,
          body: 'Carica il tuo outfit di oggi e salva la serie.',
        },
        protectEvening: {
          title: 'Kloe si sta agitando…',
          body: `I tuoi ${safeCount} ${safeCount === 1 ? 'giorno' : 'giorni'} sono appesi a un filo. Aggiungi il look di oggi prima di cena.`,
        },
        protectLastCall: {
          title: 'Ultima chiamata prima di mezzanotte 🚨',
          body: `La tua fiamma di ${safeCount} ${safeCount === 1 ? 'giorno' : 'giorni'} sta per spegnersi. Entra 5 secondi e salvala ora.`,
        },
        recoverMorning: {
          title: 'Kloe ti ha tenuto viva la fiamma per 24h in più 💔',
          body: `Ieri è sfuggito, ma sei ancora in tempo: aggiungi il tuo outfit oggi e recupera i tuoi ${safeCount} ${safeCount === 1 ? 'giorno' : 'giorni'}.`,
        },
        recoverAfternoon: {
          title: `Puoi ancora salvare i tuoi ${safeCount} ${safeCount === 1 ? 'giorno' : 'giorni'}`,
          body: 'Ti restano poche ore extra. Metti il look di oggi e la serie torna intatta.',
        },
        recoverLastCall: {
          title: 'Mancano 3 ore per recuperare la serie',
          body: `Aggiungi il tuo outfit entro le 00:00 o i tuoi ${safeCount} ${safeCount === 1 ? 'giorno' : 'giorni'} torneranno a zero.`,
        },
      };
    case 'pt':
      return {
        protectAfternoon: {
          title: `A tua série de ${safeCount} ${safeCount === 1 ? 'dia' : 'dias'} está a olhar para ti 👀`,
          body: 'Carrega o teu outfit de hoje e salva a tua série.',
        },
        protectEvening: {
          title: 'A Kloe está a ficar nervosa…',
          body: `Os teus ${safeCount} ${safeCount === 1 ? 'dia' : 'dias'} estão por um fio. Adiciona o teu look antes do jantar.`,
        },
        protectLastCall: {
          title: 'Última chamada antes da meia-noite 🚨',
          body: `A tua chama de ${safeCount} ${safeCount === 1 ? 'dia' : 'dias'} apaga-se já. Entra 5 segundos e salva-a agora.`,
        },
        recoverMorning: {
          title: 'A Kloe guardou a tua chama mais 24h 💔',
          body: `Ontem escapou, mas ainda vais a tempo: adiciona o teu outfit hoje e recupera os teus ${safeCount} ${safeCount === 1 ? 'dia' : 'dias'}.`,
        },
        recoverAfternoon: {
          title: `Ainda podes salvar os teus ${safeCount} ${safeCount === 1 ? 'dia' : 'dias'}`,
          body: 'Restam-te poucas horas extra. Põe o teu look de hoje e a série volta intacta.',
        },
        recoverLastCall: {
          title: 'Faltam 3 horas para recuperar a série',
          body: `Adiciona o teu outfit antes das 00:00 ou os teus ${safeCount} ${safeCount === 1 ? 'dia' : 'dias'} voltam a zero.`,
        },
      };
    case 'es':
    default: {
      const unit = safeCount === 1 ? 'día' : 'días';
      return {
        protectAfternoon: {
          title: `Tu racha de ${safeCount} ${unit} te está mirando 👀`,
          body: 'Sube tu outfit de hoy y salva tu racha.',
        },
        protectEvening: {
          title: 'Kloe se está poniendo nerviosa…',
          body: `Tus ${safeCount} ${unit} de racha penden de un hilo. Pon tu outfit de hoy antes de cenar.`,
        },
        protectLastCall: {
          title: 'Última llamada antes de medianoche 🚨',
          body: `Tu llama de ${safeCount} ${unit} se apaga en nada. Entra 5 segundos y sálvala ahora.`,
        },
        recoverMorning: {
          title: 'Kloe te ha guardado la llama 24h más 💔',
          body: `Ayer se escapó, pero aún estás a tiempo: añade tu outfit hoy y recupera tus ${safeCount} ${unit}.`,
        },
        recoverAfternoon: {
          title: `Todavía puedes salvar tus ${safeCount} ${unit}`,
          body: 'Te quedan unas horas de vida extra. Pon tu look de hoy y la racha vuelve intacta.',
        },
        recoverLastCall: {
          title: 'Quedan 3 horas para recuperar tu racha',
          body: `Añade tu outfit de hoy antes de las 00:00 o tus ${safeCount} ${unit} volverán a cero.`,
        },
      };
    }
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
      commentTitle: (name: string) => string;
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
      likeTitle: 'Le ha gustado tu look',
      likeBody: (n) => `${n} le ha dado like a tu publicación.`,
      commentTitle: (n) => `${n} ha comentado`,
      commentBody: (n, c) => (c ? `"${c}"` : `${n} comentó en tu look.`),
      followTitle: 'Nuevo seguidor',
      followBody: (n) => `${n} ahora sigue tu armario.`,
      followReqTitle: 'Solicitud para seguirte',
      followReqBody: (n) => `${n} quiere ver tus looks.`,
      followAccTitle: 'Ya puedes ver su armario',
      followAccBody: (n) => `${n} ha aceptado tu solicitud.`,
    },
    en: {
      justNow: 'Just now',
      fallbackActor: 'Someone',
      likeTitle: 'Liked your look',
      likeBody: (n) => `${n} liked your post.`,
      commentTitle: (n) => `${n} commented`,
      commentBody: (n, c) => (c ? `"${c}"` : `${n} commented on your look.`),
      followTitle: 'New follower',
      followBody: (n) => `${n} is now following your closet.`,
      followReqTitle: 'Follow request',
      followReqBody: (n) => `${n} wants to see your looks.`,
      followAccTitle: 'You can now see their closet',
      followAccBody: (n) => `${n} accepted your request.`,
    },
    fr: {
      justNow: 'À l’instant',
      fallbackActor: 'Quelqu’un',
      likeTitle: 'Ton look a plu',
      likeBody: (n) => `${n} a aimé ta publication.`,
      commentTitle: (n) => `${n} a commenté`,
      commentBody: (n, c) => (c ? `"${c}"` : `${n} a commenté ton look.`),
      followTitle: 'Nouvel abonné',
      followBody: (n) => `${n} suit maintenant ton dressing.`,
      followReqTitle: 'Demande d’abonnement',
      followReqBody: (n) => `${n} veut voir tes looks.`,
      followAccTitle: 'Tu peux voir son dressing',
      followAccBody: (n) => `${n} a accepté ta demande.`,
    },
    de: {
      justNow: 'Gerade eben',
      fallbackActor: 'Jemand',
      likeTitle: 'Dein Look gefällt',
      likeBody: (n) => `${n} hat deinen Beitrag gelikt.`,
      commentTitle: (n) => `${n} hat kommentiert`,
      commentBody: (n, c) => (c ? `"${c}"` : `${n} hat deinen Look kommentiert.`),
      followTitle: 'Neuer Follower',
      followBody: (n) => `${n} folgt jetzt deinem Schrank.`,
      followReqTitle: 'Folgeanfrage',
      followReqBody: (n) => `${n} möchte deine Looks sehen.`,
      followAccTitle: 'Du kannst den Schrank jetzt sehen',
      followAccBody: (n) => `${n} hat deine Anfrage angenommen.`,
    },
    it: {
      justNow: 'Proprio ora',
      fallbackActor: 'Qualcuno',
      likeTitle: 'Il tuo look è piaciuto',
      likeBody: (n) => `${n} ha messo like al tuo post.`,
      commentTitle: (n) => `${n} ha commentato`,
      commentBody: (n, c) => (c ? `"${c}"` : `${n} ha commentato il tuo look.`),
      followTitle: 'Nuovo follower',
      followBody: (n) => `${n} ora segue il tuo armadio.`,
      followReqTitle: 'Richiesta di follow',
      followReqBody: (n) => `${n} vuole vedere i tuoi look.`,
      followAccTitle: 'Ora puoi vedere il suo armadio',
      followAccBody: (n) => `${n} ha accettato la tua richiesta.`,
    },
    pt: {
      justNow: 'Agora mesmo',
      fallbackActor: 'Alguém',
      likeTitle: 'Gostou do teu look',
      likeBody: (n) => `${n} deu like à tua publicação.`,
      commentTitle: (n) => `${n} comentou`,
      commentBody: (n, c) => (c ? `"${c}"` : `${n} comentou no teu look.`),
      followTitle: 'Novo seguidor',
      followBody: (n) => `${n} agora segue o teu armário.`,
      followReqTitle: 'Pedido para seguir',
      followReqBody: (n) => `${n} quer ver os teus looks.`,
      followAccTitle: 'Já podes ver o armário',
      followAccBody: (n) => `${n} aceitou o teu pedido.`,
    },
  };

  const t = map[code];
  const actor = senderName || t.fallbackActor;

  if (type === 'like') return { title: t.likeTitle, message: t.likeBody(actor), justNow: t.justNow, fallbackActor: t.fallbackActor };
  if (type === 'comment') return { title: t.commentTitle(actor), message: t.commentBody(actor, trimmed), justNow: t.justNow, fallbackActor: t.fallbackActor };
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
    wantsToFollow: ' quiere ver tus looks.',
    startedFollowing: ' ahora sigue tu armario.',
    acceptedFollow: ' ha aceptado tu solicitud.',
    likedPost: ' le ha dado like a tu publicación.',
    commentedPrefix: ' ha comentado:',
    accept: 'Aceptar',
    reject: 'Rechazar',
    follow: 'Seguir',
    following: 'Siguiendo',
    requested: 'Solicitado',
    suggestions: {
      emptyWardrobe: {
        title: 'Empieza tu armario digital',
        body: 'Sube tus primeras prendas y te recortamos el fondo al instante.',
      },
      firstOutfit: {
        title: 'Monta tu primer outfit',
        body: 'Ya tienes ropa guardada. Combínala en el lienzo en segundos.',
      },
      emptyCalendar: {
        title: 'Pon tu outfit de hoy',
        body: 'Aún no has registrado qué llevas hoy en tu calendario.',
      },
      useKloe: {
        title: '¿No sabes qué ponerte?',
        body: 'Pregúntale a Kloe y te arma un look con tu propia ropa.',
      },
      completeProfile: {
        title: 'Dale tu toque al perfil',
        body: 'Añade tu foto y nombre para que tus amigos te encuentren fácil.',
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
    wantsToFollow: ' wants to see your looks.',
    startedFollowing: ' is now following your closet.',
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
        title: 'Start your digital closet',
        body: 'Upload your first pieces and we’ll cut out the background instantly.',
      },
      firstOutfit: {
        title: 'Build your first outfit',
        body: 'You already have pieces saved. Combine them on the canvas in seconds.',
      },
      emptyCalendar: {
        title: 'Add today’s outfit',
        body: 'You haven’t logged what you’re wearing today in your calendar yet.',
      },
      useKloe: {
        title: 'Not sure what to wear?',
        body: 'Ask Kloe and she’ll put together a look from your own clothes.',
      },
      completeProfile: {
        title: 'Make your profile yours',
        body: 'Add your photo and name so your friends can find you easily.',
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
    wantsToFollow: ' veut voir tes looks.',
    startedFollowing: ' suit maintenant ton dressing.',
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
        title: 'Commence ton dressing digital',
        body: 'Ajoute tes premières pièces, on détoure le fond instantanément.',
      },
      firstOutfit: {
        title: 'Crée ton premier outfit',
        body: 'Tu as déjà des vêtements enregistrés. Assemble-les en quelques secondes.',
      },
      emptyCalendar: {
        title: 'Ajoute ta tenue du jour',
        body: 'Tu n’as pas encore enregistré ta tenue du jour dans ton calendrier.',
      },
      useKloe: {
        title: 'Tu ne sais pas quoi porter ?',
        body: 'Demande à Kloe un look prêt avec tes propres vêtements.',
      },
      completeProfile: {
        title: 'Personnalise ton profil',
        body: 'Ajoute ta photo et ton nom pour que tes amis te retrouvent facilement.',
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
    wantsToFollow: ' möchte deine Looks sehen.',
    startedFollowing: ' folgt jetzt deinem Schrank.',
    acceptedFollow: ' hat deine Anfrage angenommen.',
    likedPost: ' hat deinen Beitrag gelikt.',
    commentedPrefix: ' hat kommentiert:',
    accept: 'Annehmen',
    reject: 'Ablehnen',
    follow: 'Folgen',
    following: 'Folge ich',
    requested: 'Angefragt',
    suggestions: {
      emptyWardrobe: {
        title: 'Starte deinen digitalen Schrank',
        body: 'Lade deine ersten Teile hoch — wir entfernen den Hintergrund sofort.',
      },
      firstOutfit: {
        title: 'Stell dein erstes Outfit zusammen',
        body: 'Du hast schon Kleidung gespeichert. Kombiniere sie in Sekunden.',
      },
      emptyCalendar: {
        title: 'Trag dein heutiges Outfit ein',
        body: 'Für heute ist noch kein Look in deinem Kalender eingetragen.',
      },
      useKloe: {
        title: 'Keine Ahnung, was du anziehen sollst?',
        body: 'Frag Kloe und sie stellt dir einen Look aus deinem Schrank zusammen.',
      },
      completeProfile: {
        title: 'Gib deinem Profil deinen Stil',
        body: 'Füge Foto und Namen hinzu, damit deine Freunde dich leicht finden.',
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
    wantsToFollow: ' vuole vedere i tuoi look.',
    startedFollowing: ' ora segue il tuo armadio.',
    acceptedFollow: ' ha accettato la tua richiesta.',
    likedPost: ' ha messo like al tuo post.',
    commentedPrefix: ' ha commentato:',
    accept: 'Accetta',
    reject: 'Rifiuta',
    follow: 'Segui',
    following: 'Seguito',
    requested: 'Richiesto',
    suggestions: {
      emptyWardrobe: {
        title: 'Inizia il tuo armadio digitale',
        body: 'Carica i primi capi e ritagliamo lo sfondo all’istante.',
      },
      firstOutfit: {
        title: 'Crea il tuo primo outfit',
        body: 'Hai già capi salvati. Abbinali sulla tela in pochi secondi.',
      },
      emptyCalendar: {
        title: 'Metti il tuo outfit di oggi',
        body: 'Non hai ancora registrato cosa indossi oggi nel calendario.',
      },
      useKloe: {
        title: 'Non sai cosa mettere?',
        body: 'Chiedi a Kloe e ti prepara un look con i tuoi vestiti.',
      },
      completeProfile: {
        title: 'Dai il tuo tocco al profilo',
        body: 'Aggiungi foto e nome così i tuoi amici ti trovano subito.',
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
    wantsToFollow: ' quer ver os teus looks.',
    startedFollowing: ' agora segue o teu armário.',
    acceptedFollow: ' aceitou o teu pedido.',
    likedPost: ' deu like à tua publicação.',
    commentedPrefix: ' comentou:',
    accept: 'Aceitar',
    reject: 'Recusar',
    follow: 'Seguir',
    following: 'A seguir',
    requested: 'Pedido enviado',
    suggestions: {
      emptyWardrobe: {
        title: 'Começa o teu armário digital',
        body: 'Carrega as primeiras peças e recortamos o fundo na hora.',
      },
      firstOutfit: {
        title: 'Monta o teu primeiro outfit',
        body: 'Já tens roupa guardada. Combina-a na tela em segundos.',
      },
      emptyCalendar: {
        title: 'Põe o teu outfit de hoje',
        body: 'Ainda não registaste o que vestes hoje no calendário.',
      },
      useKloe: {
        title: 'Não sabes o que vestir?',
        body: 'Pergunta à Kloe e ela monta um look com a tua própria roupa.',
      },
      completeProfile: {
        title: 'Dá o teu toque ao perfil',
        body: 'Adiciona foto e nome para os teus amigos te encontrarem facilmente.',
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
