/* Quantaly Unified Service Worker v3.1
 * - Offline precaching of app shell, /offline, /privacy, and PWA icons
 * - Network-first for HTML navigations with graceful /offline fallback
 * - Cache-first / stale-while-revalidate for static assets
 * - Native & Push notifications with Quantaly app logo and deep-link tab routing
 * - SAFE opt-in update flow: NEVER auto-calls skipWaiting() while user types!
 *   Waits for explicit { type: 'SKIP_WAITING' } from the discreet update toast.
 */

const CACHE_VERSION = 'quantaly-pwa-v3.1.0';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

const PRECACHE_URLS = [
  '/',
  '/offline',
  '/privacy',
  '/manifest.json',
  '/pwa-192.png',
  '/pwa-512.png',
  '/pwa-maskable-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(STATIC_CACHE).then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      ),
      // Evict stale unhashed /_next/static/ dev chunks from legacy runtime caches immediately
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('quantaly-pwa-') && k.endsWith('-runtime'))
            .map((k) =>
              caches.open(k).then((cache) =>
                cache.keys().then((reqs) =>
                  Promise.all(
                    reqs
                      .filter((r) => new URL(r.url).pathname.startsWith('/_next/static/'))
                      .map((r) => cache.delete(r))
                  )
                )
              )
            )
        )
      ),
    ])
  );
  // Intentionally do NOT call self.skipWaiting() here to prevent mid-session reloads
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('quantaly-pwa-') && k !== STATIC_CACHE && k !== RUNTIME_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (!event.data || typeof event.data !== 'object') return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API routes or Next.js hot/internal data endpoints that require fresh auth
  if (url.pathname.startsWith('/api/')) return;

  // Navigation requests: Network-first with /offline fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const offlineFallback = await caches.match('/offline');
          if (offlineFallback) return offlineFallback;
          return new Response('Quantaly Offline', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        })
    );
    return;
  }

  // Next.js JS/CSS bundles: Network-first with offline cache fallback so SSR HTML and client chunks always match
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches
              .open(RUNTIME_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Immutable static media, icons & manifest: Stale-while-revalidate
  if (
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname === '/manifest.json'
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches
                .open(RUNTIME_CACHE)
                .then((cache) => cache.put(request, copy))
                .catch(() => undefined);
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkPromise;
      })
    );
  }
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Quantaly',
    body: 'Hai una nuova notifica didattica su Quantaly.',
    tab: 'dashboard',
    url: '/',
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      const targetTab = typeof parsed.tab === 'string' ? parsed.tab : payload.tab;
      payload = {
        title: parsed.title || payload.title,
        body: parsed.body || payload.body,
        tab: targetTab,
        url: typeof parsed.url === 'string' ? parsed.url : `/?tab=${encodeURIComponent(targetTab)}`,
      };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192.png',
      badge: '/pwa-192.png',
      data: {
        tab: payload.tab,
        url: payload.url,
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetTab = typeof data.tab === 'string' ? data.tab : 'dashboard';
  const targetUrl =
    typeof data.url === 'string' && data.url.startsWith('/')
      ? data.url
      : `/?tab=${encodeURIComponent(targetTab)}`;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          await client.focus();
          try {
            client.postMessage({ type: 'NOTIFICATION_NAVIGATE', tab: targetTab });
          } catch {
            // ignore postMessage failures on closing tabs
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
