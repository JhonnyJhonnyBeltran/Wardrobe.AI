import type { StateStorage } from 'zustand/middleware';

/**
 * Debounced & deduplicated localStorage adapter for Zustand `persist`.
 * Prevents synchronous `JSON.stringify` + `localStorage.setItem` main-thread stalls
 * when ephemeral fields (search query, tab switches, loading flags, scroll position)
 * update rapidly on mobile/iOS WKWebView.
 */
export function createDebouncedLocalStorage(delayMs = 600): StateStorage {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const lastWritten = new Map<string, string>();

  return {
    getItem: (name: string): string | null => {
      if (typeof window === 'undefined') return null;
      try {
        const val = window.localStorage.getItem(name);
        if (val !== null) lastWritten.set(name, val);
        return val;
      } catch {
        return null;
      }
    },
    setItem: (name: string, value: string): void => {
      if (typeof window === 'undefined') return;
      if (lastWritten.get(name) === value) return;

      const existing = timers.get(name);
      if (existing) clearTimeout(existing);

      const timer = setTimeout(() => {
        timers.delete(name);
        if (lastWritten.get(name) === value) return;
        try {
          window.localStorage.setItem(name, value);
          lastWritten.set(name, value);
        } catch {
          // Ignore quota exceeded / private mode errors
        }
      }, delayMs);

      timers.set(name, timer);
    },
    removeItem: (name: string): void => {
      if (typeof window === 'undefined') return;
      const existing = timers.get(name);
      if (existing) {
        clearTimeout(existing);
        timers.delete(name);
      }
      lastWritten.delete(name);
      try {
        window.localStorage.removeItem(name);
      } catch {}
    },
  };
}
