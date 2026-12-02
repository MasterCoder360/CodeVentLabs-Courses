/* ============================================================
   CodeVent Labs — install / offline plumbing

   Loaded on every page. It does two jobs:

   1. Registers sw.js, so the site keeps working offline and
      browsers are willing to offer "Install app".
   2. Catches the browser's install prompt and holds on to it, so
      install.html can fire it from a real button instead of
      hoping the browser shows its own banner.

   Everything is exposed on window.CVL_PWA. Browsers that have no
   install support (iOS Safari, Firefox) simply report
   canPrompt: false and the install page falls back to manual
   steps.
   ============================================================ */

(() => {
    'use strict';

    const SW_URL = 'sw.js';
    const listeners = new Set();

    let deferredPrompt = null;
    let installed = false;

    function standalone() {
        return window.matchMedia('(display-mode: standalone)').matches ||
               window.matchMedia('(display-mode: fullscreen)').matches ||
               window.matchMedia('(display-mode: minimal-ui)').matches ||
               window.navigator.standalone === true;
    }

    function platform() {
        const ua = navigator.userAgent;
        const touchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
        const iOS = /iPad|iPhone|iPod/.test(ua) || touchMac;
        const android = /Android/.test(ua);
        const firefox = /Firefox|FxiOS/.test(ua);
        const safari = !firefox && !android &&
            /Safari/.test(ua) && !/Chrome|CriOS|Edg|OPR|SamsungBrowser/.test(ua);
        return { iOS, android, safari, firefox, desktop: !iOS && !android };
    }

    function snapshot() {
        return {
            canPrompt: !!deferredPrompt,
            installed: installed || standalone(),
            standalone: standalone(),
            offlineReady: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
            platform: platform()
        };
    }

    function emit() {
        const state = snapshot();
        listeners.forEach((fn) => {
            try { fn(state); } catch (err) { /* a listener must not break the page */ }
        });
    }

    /* ---------- service worker ---------- */
    if ('serviceWorker' in navigator) {
        /* Ask for sw.js itself from the network, and take a new worker as
           soon as it is ready, so a deploy is never served from an old
           cache for the rest of the session. */
        navigator.serviceWorker.register(SW_URL, { updateViaCache: 'none' })
            .then((registration) => {
                emit();
                registration.update().catch(() => {});
            })
            .catch(() => {});
        navigator.serviceWorker.ready.then((registration) => {
            emit();
            registration.update().catch(() => {});
        }).catch(() => {});

        const hadController = !!navigator.serviceWorker.controller;
        let reloading = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            emit();
            /* A worker only takes over mid-session when it replaced an older
               one, so this is an update: load the page again with the new
               files (the admin page especially must never mix versions). */
            if (!hadController || reloading) return;
            reloading = true;
            window.location.reload();
        });
    }

    /* ---------- install prompt ---------- */
    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        deferredPrompt = event;
        emit();
    });

    window.addEventListener('appinstalled', () => {
        installed = true;
        deferredPrompt = null;
        emit();
    });

    async function promptInstall() {
        if (!deferredPrompt) return 'unavailable';
        const event = deferredPrompt;
        deferredPrompt = null;
        try {
            event.prompt();
        } catch (err) {
            /* Some browsers throw here after an earlier dismissal; the
               caller falls back to the manual steps. */
            emit();
            return 'unavailable';
        }
        /* userChoice settles when the dialog closes, but a browser that
           suppresses the dialog never settles it at all — bound the wait
           so the button can never sit disabled forever. */
        let outcome = 'dismissed';
        try {
            const choice = await Promise.race([
                event.userChoice,
                new Promise((resolve) => setTimeout(() => resolve(null), 20000))
            ]);
            if (choice && choice.outcome) outcome = choice.outcome;
        } catch (err) { /* older browsers have no userChoice */ }
        emit();
        return outcome;
    }

    window.CVL_PWA = {
        snapshot,
        promptInstall,
        /* fn(state) runs now and on every change; returns an unsubscribe. */
        onChange(fn) {
            listeners.add(fn);
            try { fn(snapshot()); } catch (err) {}
            return () => listeners.delete(fn);
        }
    };

    emit();
})();
