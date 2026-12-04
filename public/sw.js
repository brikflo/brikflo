/* Brikflo service worker — hand-written, no Workbox.
 * v3 (4 Dec 2026 — the stale-homepage fix): v2 precached the app-shell
 * routes ('/', '/properties', ...) as HTML and served navigations to them
 * stale-while-revalidate from the STATIC cache, while the background
 * revalidation wrote the fresh copy to the RUNTIME cache — which
 * caches.match() never preferred over the static precache. Result: a phone
 * that installed v2 kept rendering the homepage HTML from install day
 * forever, including the pre-fix 1280px-wide layout that shows the hero in
 * a narrow left column on iPhones. v3 stops precaching HTML entirely:
 * navigations are network-first (fresh HTML wins), with the runtime cache
 * as the offline fallback. Static assets stay stale-while-revalidate.
 * Runtime cache is capped (80 entries, oldest-first trim) so the cache
 * cannot grow without bound on low-storage phones. */
const CACHE_VERSION = 'brikflo-v3';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const OFFLINE_URL = '/offline.html';
const RUNTIME_CACHE_MAX = 80;

// Only truly static assets are precached. HTML pages are NEVER precached
// (see the v3 note above): a precached '/' is served forever by the
// stale-while-revalidate handler and can never be refreshed by the
// background revalidation, which writes to a different cache.
const PRECACHE_URLS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/favicon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        // addAll would fail the whole install on one bad URL; cache each
        // URL independently so a single 404 never blocks the worker.
        Promise.allSettled(
          PRECACHE_URLS.map((url) => cache.add(url)),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('brikflo-') && key !== STATIC_CACHE && key !== RUNTIME_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Lets the page ask the waiting worker to take over immediately after an
// update (ServiceWorkerRegister posts this when a new worker is found).
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    /\.(?:js|css|png|jpg|jpeg|webp|avif|svg|ico|woff|woff2|ttf)$/i.test(url.pathname)
  );
}

/** Put a response in the runtime cache, trimming oldest-first past the cap. */
function putRuntime(request, response) {
  if (!response || !response.ok) return;
  const copy = response.clone();
  caches.open(RUNTIME_CACHE).then((cache) => {
    cache.put(request, copy).then(() => {
      cache.keys().then((keys) => {
        if (keys.length > RUNTIME_CACHE_MAX) {
          // Cache keys come back in insertion order — oldest first.
          cache.delete(keys[0]);
        }
      });
    });
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests — ALL pages, app shell included, are network-first
  // (v3: the old app-shell stale-while-revalidate served the precached '/'
  // HTML forever, freezing the homepage at the install-day build). The
  // runtime cache is only the offline fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          putRuntime(request, response);
          return response;
        })
        .catch(() =>
          caches
            .match(request, { ignoreSearch: true })
            .then((cached) => cached || caches.match(OFFLINE_URL)),
        ),
    );
    return;
  }

  // Static assets: stale-while-revalidate.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            putRuntime(request, response);
            return response;
          })
          .catch(() => cached);
        return cached || network;
      }),
    );
    return;
  }

  // Same-origin API / data requests: network-first with cache fallback.
  event.respondWith(
    fetch(request)
      .then((response) => {
        putRuntime(request, response);
        return response;
      })
      .catch(() => caches.match(request)),
  );
});
