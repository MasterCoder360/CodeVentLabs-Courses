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

const VERSION = 'v40';
const CACHE = `cvl-${VERSION}`;
/* The Rive runtime comes from a CDN, so it needs its own cache: the
   app cache only holds files from this site. */
const RUNTIME_CACHE = `cvl-runtime-${VERSION}`;
const RUNTIME = 'https://cdn.jsdelivr.net/npm/@rive-app/canvas@2.59.0/rive.min.js';
const RUNTIME_WASM = 'https://unpkg.com/@rive-app/canvas@2.59.0/rive.wasm';

/* The runtime is two files: the script, and the WebAssembly build it
   fetches from unpkg. Both must be cached or the file cannot start
   offline. */
function isRuntime(url) {
    let parsed;
    try { parsed = new URL(url); } catch (err) { return false; }
    const host = parsed.hostname;
    if (host !== 'cdn.jsdelivr.net' && host !== 'unpkg.com') return false;
    return parsed.pathname.endsWith('/rive.min.js') || parsed.pathname.endsWith('/rive.wasm');
}

/* The app shell. Each entry is optional on its own, so one missing
   file can never leave the install step stuck half-done. */
const PRECACHE = [
    'index.html',
    'account.html',
    'admin.html',
    'teacher.html',
    'certificate.html',
    'teacher.css?v=5',
    'certificate.css?v=1',
    'certificate.js?v=1',
    'teacher.js?v=4',
    'live.html',
    'live.css',
    'live.js',
    'install.html',
    'city.html',
    'city-3d.html',
    'style.css',
    'fun.css?v=3',
    'fun.js?v=3',
    'mascot.css',
    'people.css?v=5',
    'people.js?v=9',
    'kid.riv',
    'city.riv',
    'city.css?v=18',
    'city.js?v=16',
    'city-rive.js?v=2',
    'city-visor.js?v=4',
    'visor.json',
    'paywall.css',
    'account.css?v=4',
    'admin.css',
    'install.css',
    'icons.js',
    'lessons.js',
    'lessons-units-2.js',
    'lessons-units-3.js',
    'lessons-units-4.js',
    'lessons-units-5.js',
    'lessons-units-6.js',
    'cloud.js?v=10',
    'script.js?v=7',
    'account.js?v=6',
    'admin.js?v=6',
    'admin.css?v=5',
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
        /* The Rive runtime is cached on its first request, in the
           fetch handler below: a cross-origin fetch does not run
           inside install. */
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
        const runtimeKeys = await caches.keys();
        await Promise.all(runtimeKeys
            .filter((key) => key.startsWith('cvl-runtime-') && key !== RUNTIME_CACHE)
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

/* Warm the runtime cache once: the script and the WebAssembly build.
   A cross-origin fetch is not allowed in install, so the first request
   of this worker does it. */
let runtimeWarm = null;
function warmRuntime() {
    if (runtimeWarm) return runtimeWarm;
    runtimeWarm = (async () => {
        const cache = await caches.open(RUNTIME_CACHE);
        for (const url of [RUNTIME, RUNTIME_WASM]) {
            try {
                if (await cache.match(url)) continue;
                const response = await fetch(url, { credentials: 'omit' });
                if (response && response.ok) await cache.put(url, response);
            } catch (err) {
                /* offline: the fetch handler retries on the next visit */
            }
        }
    })();
    return runtimeWarm;
}

/* The Rive runtime and its WebAssembly build: cached copy at once,
   fresh copy for next time. */
async function runtimeFirst(request) {
    const cache = await caches.open(RUNTIME_CACHE);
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
    if (cacheable(request)) event.waitUntil(warmRuntime());
    if (isRuntime(request.url)) {
        event.respondWith(runtimeFirst(request));
        return;
    }
    if (!cacheable(request)) return;

    if (request.mode === 'navigate') {
        event.respondWith(networkFirst(request));
        return;
    }

    event.respondWith(staleWhileRevalidate(request));
});
