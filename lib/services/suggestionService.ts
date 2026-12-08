import { supabase } from '@/lib/supabase/client';
import {
  getClientActiveLanguage,
  getNotificationUiCopy,
  formatRelativeTime,
  type SupportedNotificationLang,
} from '@/lib/notifications/notificationCopy';

export interface SmartNotification {
    id: string;
    type: 'system';
    title?: string;
    content: string;
    time: string;
    timestamp: number;
    actor: {
        id: string;
        username: string;
        name: string;
        avatar: string;
    };
}

const SUGGESTIONS = {
    EMPTY_WARDROBE: 'sys_empty_wardrobe',
    FIRST_OUTFIT: 'sys_first_outfit',
    EMPTY_CALENDAR: 'sys_empty_calendar',
    USE_AI: 'sys_use_ai',
    COMPLETE_PROFILE: 'sys_complete_profile',
};

const COOLDOWN_MS = 24 * 60 * 60 * 1000;

function formatDateToSQL(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function canShowSuggestion(key: string): boolean {
    if (typeof window === 'undefined') return false;
    try {
        const lastShown = localStorage.getItem(`klozet_suggestion_${key}`);
        if (!lastShown) return true;
        return Date.now() - Number(lastShown) > COOLDOWN_MS;
    } catch {
        return true;
    }
}

function markAsShown(key: string) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(`klozet_suggestion_${key}`, String(Date.now()));
    } catch {}
}

export async function getSmartSuggestions(
    userId: string,
    lang?: SupportedNotificationLang
): Promise<SmartNotification[]> {
    const suggestions: SmartNotification[] = [];
    const now = new Date();
    const activeLang = lang || getClientActiveLanguage();
    const copy = getNotificationUiCopy(activeLang);
    const nowLabel = formatRelativeTime(now.toISOString(), activeLang);

    try {
        const [
            { count: itemsCount },
            { count: outfitsCount },
            { count: calendarCount },
            { data: userData }
        ] = await Promise.all([
            supabase.from('clothing_items').select('*', { count: 'exact', head: true }).eq('user_id', userId),
            supabase.from('outfits').select('*', { count: 'exact', head: true }).eq('user_id', userId),
            supabase.from('calendar_outfits').select('*', { count: 'exact', head: true }).eq('user_id', userId).eq('date', formatDateToSQL(now)),
            supabase.from('profiles').select('avatar_url, full_name').eq('id', userId).maybeSingle()
        ]);

        const items = itemsCount || 0;
        const outfits = outfitsCount || 0;
        const hasCalendarToday = (calendarCount || 0) > 0;

        if (items < 3 && canShowSuggestion(SUGGESTIONS.EMPTY_WARDROBE)) {
            suggestions.push({
                id: SUGGESTIONS.EMPTY_WARDROBE + '_' + now.getTime(),
                type: 'system',
                title: copy.suggestions.emptyWardrobe.title,
                content: copy.suggestions.emptyWardrobe.body,
                time: nowLabel,
                timestamp: now.getTime(),
                actor: { id: 'system', username: 'klozet', name: 'Klozet', avatar: '' }
            });
            markAsShown(SUGGESTIONS.EMPTY_WARDROBE);
        }

        if (items >= 3 && outfits === 0 && canShowSuggestion(SUGGESTIONS.FIRST_OUTFIT)) {
            suggestions.push({
                id: SUGGESTIONS.FIRST_OUTFIT + '_' + now.getTime(),
                type: 'system',
                title: copy.suggestions.firstOutfit.title,
                content: copy.suggestions.firstOutfit.body,
                time: nowLabel,
                timestamp: now.getTime() - 1000,
                actor: { id: 'system', username: 'klozet', name: 'Klozet', avatar: '' }
            });
            markAsShown(SUGGESTIONS.FIRST_OUTFIT);
        }

        if (outfits > 0 && !hasCalendarToday && canShowSuggestion(SUGGESTIONS.EMPTY_CALENDAR)) {
            suggestions.push({
                id: SUGGESTIONS.EMPTY_CALENDAR + '_' + now.getTime(),
                type: 'system',
                title: copy.suggestions.emptyCalendar.title,
                content: copy.suggestions.emptyCalendar.body,
                time: nowLabel,
                timestamp: now.getTime() - 2000,
                actor: { id: 'system', username: 'klozet', name: 'Klozet', avatar: '' }
            });
            markAsShown(SUGGESTIONS.EMPTY_CALENDAR);
        }

        if (outfits > 3 && items > 5 && canShowSuggestion(SUGGESTIONS.USE_AI) && Math.random() > 0.6) {
            suggestions.push({
                id: SUGGESTIONS.USE_AI + '_' + now.getTime(),
                type: 'system',
                title: copy.suggestions.useKloe.title,
                content: copy.suggestions.useKloe.body,
                time: nowLabel,
                timestamp: now.getTime() - 3000,
                actor: { id: 'system', username: 'klozet', name: 'Klozet', avatar: '' }
            });
            markAsShown(SUGGESTIONS.USE_AI);
        }

        const user = userData as any;
        if (user && (!user.avatar_url || !user.full_name) && canShowSuggestion(SUGGESTIONS.COMPLETE_PROFILE)) {
            suggestions.push({
                id: SUGGESTIONS.COMPLETE_PROFILE + '_' + now.getTime(),
                type: 'system',
                title: copy.suggestions.completeProfile.title,
                content: copy.suggestions.completeProfile.body,
                time: nowLabel,
                timestamp: now.getTime() - 4000,
                actor: { id: 'system', username: 'klozet', name: 'Klozet', avatar: '' }
            });
            markAsShown(SUGGESTIONS.COMPLETE_PROFILE);
        }
    } catch (err) {
        console.error('Error fetching smart suggestions:', err);
    }

    return suggestions;
}
