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
