'use client';

/**
 * useTranslation Hook
 * Provides reactive translations (`t`), React-safe phrase lookup (`tr`), and `localeTag`
 * across all 6 supported languages: es, en, fr, de, it, pt.
 */

import { useCallback } from 'react';
import { useLanguageStore } from '@/store/languageStore';
import { translations, type Translations, type Language } from './translations';
import { translateSpanishString } from './autoTranslate';

const LOCALE_TAGS: Record<Language, string> = {
  es: 'es-ES',
  en: 'en-US',
  fr: 'fr-FR',
  de: 'de-DE',
  it: 'it-IT',
  pt: 'pt-PT',
};

export function useTranslation() {
  const language = useLanguageStore((state) => state.language);
  const setLanguage = useLanguageStore((state) => state.setLanguage);
  const t: Translations = translations[language] || translations.es;
  const localeTag: string = LOCALE_TAGS[language] || 'es-ES';

  const tr = useCallback(
    (esText: string): string => {
      if (language === 'es' || !esText) return esText;
      return translateSpanishString(esText, language) ?? esText;
    },
    [language]
  );

  return { t, tr, localeTag, language, setLanguage };
}

// Helper function to get nested translation values
export function getNestedTranslation(obj: any, path: string): string {
  return path.split('.').reduce((current, key) => current?.[key], obj) || path;
}
