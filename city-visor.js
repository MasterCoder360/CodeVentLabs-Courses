/* ============================================================
   CodeVent City — the flight visor (Lottie)

   The visor is one Lottie file, `visor.json`, drawn over the WebGL
   canvas in its own layer. lottie-web comes from a CDN, so this file
   treats it as optional: if the script, the JSON or the first frame
   fails, the layer stays hidden and the city is untouched.

   The overlay ignores the mouse, so dragging, walking and firing
   still reach the 3D scene below it.
   ============================================================ */
(function () {
    'use strict';

    const host = document.getElementById('visorLayer');
    if (!host) return;

    const SOURCE = 'visor.json';
    const RUNTIME = 'https://cdn.jsdelivr.net/npm/lottie-web@5.12.2/build/player/lottie.min.js';

    let animation = null;
    let started = false;

    function show() {
        host.hidden = false;
    }

    function hide() {
        host.hidden = true;
    }

    function stop() {
        if (animation) {
            animation.destroy();
            animation = null;
        }
        hide();
    }

    function still() {
        if (!animation) return;
        animation.goToAndStop(48, true);
        show();
    }

    function start() {
        if (started) return;
        started = true;

        if (!window.lottie || typeof window.lottie.loadAnimation !== 'function') {
            hide();
            return;
        }

        const calm = window.matchMedia
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        try {
            animation = window.lottie.loadAnimation({
                container: host,
                renderer: 'svg',
                loop: !calm,
                autoplay: !calm,
                path: SOURCE,
                rendererSettings: {
                    /* fill the screen and crop: a visor should reach the
                       edges of the view, not float in the middle */
                    preserveAspectRatio: 'xMidYMid slice'
                }
            });
        } catch (err) {
            hide();
            return;
        }

        animation.addEventListener('DOMLoaded', function () {
            if (calm) still();
            else show();
        });
        animation.addEventListener('data_failed', stop);

        /* stop the drawing while the tab is in the background */
        document.addEventListener('visibilitychange', function () {
            if (!animation) return;
            if (document.hidden) animation.pause();
            else animation.play();
        });
    }

    if (window.lottie) {
        start();
        return;
    }

    const tag = document.createElement('script');
    tag.src = RUNTIME;
    tag.async = true;
    tag.onload = start;
    tag.onerror = hide;
    document.head.appendChild(tag);
})();
