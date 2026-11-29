'use client';

/**
 * LanguageDomTranslator - Disabled to eliminate DOM mutation observer race conditions
 * with React 19 fiber reconciler during page unmounts.
 */
export default function LanguageDomTranslator() {
  return null;
}
