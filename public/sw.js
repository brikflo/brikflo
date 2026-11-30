/* Brikflo service worker — hand-written, no Workbox.
 * v2 (Worker C — speed + animated design): app-shell precaching. The shell
 * routes + offline page + icons are cached at install, so a repeat visit
 * (or a cold start inside the Android WebView) paints instantly from cache
 * while the network revalidates in the background. API stays network-first
 * (listings must be fresh); static assets stay stale-while-revalidate.
 * Runtime cache is capped (80 entries, oldest-first trim) so the cache
 * cannot grow without bound on low-storage phones. */
const CACHE_VERSION = 'brikflo-v2';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const OFFLINE_URL = '/offline.html';
const RUNTIME_CACHE_MAX = 80;

const PRECACHE_URLS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/favicon.svg',
];

// App shell: the routes the Android app opens first. Precached as HTML so
// repeat visits render without waiting on the network at all.
const APP_SHELL = ['/', '/properties', '/marketplace', '/stays', '/search'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        // addAll would fail the whole install on one bad URL; cache each
        // URL independently so a single 404 never blocks the worker.
        Promise.allSettled(
          [...PRECACHE_URLS, ...APP_SHELL].map((url) => cache.add(url)),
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

function isAppShell(url) {
  return APP_SHELL.includes(url.pathname);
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

  // Navigation requests.
  if (request.mode === 'navigate') {
    // App shell: stale-while-revalidate — paint instantly from the precache,
    // refresh the cached copy in the background for next time.
    if (isAppShell(url)) {
      event.respondWith(
        caches.match(request, { ignoreSearch: true }).then((cached) => {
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
    // Other pages: network-first, fall back to the offline page.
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
