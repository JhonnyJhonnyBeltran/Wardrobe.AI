// Service Worker for Klozet — Offline Caching (Static, Media & Pages) + Web Push
// Pure vanilla JavaScript (ES6)

const STATIC_CACHE = 'klozet-static-v3';
const MEDIA_CACHE = 'klozet-media-v3';
const PAGES_CACHE = 'klozet-pages-v3';
const MAX_MEDIA_ENTRIES = 220;

function fetchWithTimeout(req, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(req, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

const PRECACHE_ASSETS = [
  '/k-bubble-black.png',
  '/k-bubble-white.png',
  '/k-bubble-pink.png',
  '/kloe-blink-open.png',
  '/kloe-blink-half.png',
  '/kloe-blink-closed.png',
  '/kloe-black-open.png',
  '/kloe-black-half.png',
  '/kloe-black-closed.png',
  '/streak-flame.png',
  '/favicon.png',
];

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxEntries) {
      const toDelete = keys.slice(0, keys.length - maxEntries);
      await Promise.all(toDelete.map((req) => cache.delete(req)));
    }
  } catch (e) {}
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const allowed = new Set([STATIC_CACHE, MEDIA_CACHE, PAGES_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => !allowed.has(k))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Never intercept /sw.js, Next.js RSC/prefetch payloads, API routes, or Supabase DB/auth calls
  if (
    url.pathname === '/sw.js' ||
    url.pathname.startsWith('/api/') ||
    url.searchParams.has('_rsc') ||
    req.headers.get('rsc') === '1' ||
    req.headers.has('next-router-prefetch')
  ) {
    return;
  }
  if (url.hostname.includes('supabase.co') && !url.pathname.includes('/storage/v1/object/public/')) {
    return;
  }

  // 1. Supabase public garment/outfit/avatar images -> Cache-First with bounded timeout
  if (url.hostname.includes('supabase.co') && url.pathname.includes('/storage/v1/object/public/')) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const networkRes = await fetchWithTimeout(req, 8000);
          if (networkRes && networkRes.ok) {
            cache.put(req, networkRes.clone());
            trimCache(MEDIA_CACHE, MAX_MEDIA_ENTRIES);
          }
          return networkRes;
        } catch (err) {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // Only cache same-origin static assets and navigations below
  if (url.origin !== self.location.origin) return;

  // 2. Next.js hashed static chunks, icons, brand PNGs, fonts -> Cache-First with timeout
  if (
    url.pathname.startsWith('/_next/static/') ||
    /\.(png|jpg|jpeg|webp|svg|woff2|woff)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const networkRes = await fetchWithTimeout(req, 8000);
          if (networkRes && networkRes.ok) {
            cache.put(req, networkRes.clone());
          }
          return networkRes;
        } catch (err) {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // 3. App HTML page navigations -> Network-First (4s timeout) with instant cached fallback on flaky WiFi
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.open(PAGES_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetchWithTimeout(req, 4000);
          if (networkRes && networkRes.ok) {
            cache.put(req, networkRes.clone());
          }
          return networkRes;
        } catch (err) {
          const cached = await cache.match(req);
          if (cached) return cached;
          const fallback = await cache.match('/closet') || await cache.match('/');
          return fallback || Response.error();
        }
      })
    );
  }
});

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data = {};
  try {
    data = event.data.json();
  } catch (e) {
    data = { body: event.data.text() };
  }

  const options = {
    body: data.body || '',
    icon: data.icon || '/icon-192x192.png',
    badge: data.badge || '/badge-72x72.png',
    tag: data.tag || 'klozet-notification',
    data: data.data || {},
    vibrate: [100, 50, 100],
    renotify: true,
    requireInteraction: false,
    actions: data.actions || [],
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'Klozet', options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = event.notification.data || {};

  if (data.url) {
    event.waitUntil(self.clients.openWindow(data.url));
  } else {
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow('/');
        }
      })
    );
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
