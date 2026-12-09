/* ============================================================
   CodeVent Labs — service worker

   Keeps the course site usable with no connection. Three rules:

   1. Navigations are network-first, so a fresh deploy is seen at
      once, with the cached copy as the offline fallback.
   2. Static files are stale-while-revalidate: the cached copy is
      served immediately and refreshed in the background.
   3. Anything cross-origin (the accounts API in cloud/) is left
      completely alone — it must never be served from cache.

   Bump VERSION whenever the shell changes; old caches are deleted
   on activate.
   ============================================================ */

const VERSION = 'v20';
const CACHE = `cvl-${VERSION}`;

/* The app shell. Each entry is optional on its own, so one missing
   file can never leave the install step stuck half-done. */
const PRECACHE = [
    'index.html',
    'account.html',
    'install.html',
    'city.html',
    'style.css',
    'mascot.css',
    'people.css?v=4',
    'people.js?v=4',
    'city.css',
    'city.js',
    'paywall.css',
    'account.css',
    'install.css',
    'icons.js',
    'lessons.js',
    'lessons-units-2.js',
    'lessons-units-3.js',
    'lessons-units-4.js',
    'lessons-units-5.js',
    'lessons-units-6.js',
    'cloud.js',
    'script.js',
    'account.js',
    'pwa.js',
    'install.js',
    'manifest.json',
    'favicon.ico',
    'favicon.svg',
    'apple-touch-icon.png',
    'navlogo.png',
    'navlogo2.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        await Promise.all(PRECACHE.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
        ));
        // Take over at once so a deploy is never stuck behind an open tab.
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys
            .filter((key) => key.startsWith('cvl-') && key !== CACHE)
            .map((key) => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener('message', (event) => {
    if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function cacheable(request) {
    if (request.method !== 'GET') return false;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return false;   // the API stays live
    if (url.pathname.includes('/admin')) return false;       // the owner page never uses the cache
    return true;
}

/* Fresh page when online, cached page when not. */
async function networkFirst(request) {
    const cache = await caches.open(CACHE);
    try {
        const response = await fetch(request);
        if (response && response.ok) cache.put(request, response.clone());
        return response;
    } catch (err) {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        const shell = await cache.match('index.html');
        if (shell) return shell;
        return new Response('Offline', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
    }
}

/* Cached file now, refreshed copy for next time. */
async function staleWhileRevalidate(request) {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: true });
    const network = fetch(request)
        .then((response) => {
            if (response && response.ok) cache.put(request, response.clone());
            return response;
        })
        .catch(() => null);
    return cached || (await network) || new Response('', { status: 504 });
}

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (!cacheable(request)) return;

    if (request.mode === 'navigate') {
        event.respondWith(networkFirst(request));
        return;
    }

    event.respondWith(staleWhileRevalidate(request));
});
