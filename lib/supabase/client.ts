/**
 * Supabase Client Configuration
 * Includes a global fetch timeout wrapper (15s default, 35s for Storage uploads)
 * so flaky mobile WiFi / half-open WKWebView TCP sockets never hang indefinitely.
 */

import { createBrowserClient } from '@supabase/ssr';
import type { Database } from './database.types';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://zitsnkacbmkeqnkjasbr.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_VRuWVE-qd-9QdweTy8GxXA_0rRGx72L';

const COOKIE_OPTIONS = {
  name: 'wardrobe-auth',
  maxAge: 60 * 60 * 24 * 30, // 30 days
  path: '/',
  sameSite: 'lax' as const,
};

const DEFAULT_FETCH_TIMEOUT_MS = 15_000;
const STORAGE_UPLOAD_TIMEOUT_MS = 35_000;

const fetchWithTimeout: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const isStorageUpload = url.includes('/storage/v1/object/');
  const timeoutMs = isStorageUpload ? STORAGE_UPLOAD_TIMEOUT_MS : DEFAULT_FETCH_TIMEOUT_MS;

  const controller = new AbortController();
  const externalSignal = init?.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
};

// Ensure a strict singleton pattern across the entire browser session,
// even if Next.js re-evaluates this module during SPA navigation chunks.
// This prevents multiple GoTrue instances from broadcasting conflicting auth events.
const getSupabaseBrowserClient = () => {
  if (typeof window === 'undefined') {
    // SSR: create a fresh client per request (no singleton needed server-side)
    return createBrowserClient<Database>(supabaseUrl, supabaseAnonKey, {
      cookieOptions: COOKIE_OPTIONS,
    });
  }

  // Client-side: persist the singleton on the window object
  if (!(window as any)._klozetSupabaseClient) {
    (window as any)._klozetSupabaseClient = createBrowserClient<Database>(supabaseUrl, supabaseAnonKey, {
      cookieOptions: COOKIE_OPTIONS,
      global: {
        fetch: fetchWithTimeout,
      },
    });
  }

  return (window as any)._klozetSupabaseClient;
};

export const supabase = getSupabaseBrowserClient();
