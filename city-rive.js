/* ============================================================
   CodeVent Labs — CodeVent City, drawn in Rive

   The whole city is one Rive file, `city.riv`, built with the
   Rive CLI: a vector skyline, the HQ tower with its LED sign,
   hover traffic and two state machine layers. This file does
   three things:

     * loads the file with the Rive canvas runtime;
     * drives the `mood` input: 0 night, 1 day, 2 dusk;
     * waits for the city's own frames before it hides the loader,
       because a file made on the free Rive plan opens with the
       Rive splash.

   If the file or the runtime does not load, the page shows a
   short message and the 3D walkabout link still works.
   ============================================================ */
(function () {
    'use strict';

    const canvas = document.getElementById('cityCanvas');
    if (!canvas) return;

    const loader = document.getElementById('cityLoader');
    const fallback = document.getElementById('cityFallback');
    const moodBtn = document.getElementById('moodBtn');
    const moodLabel = document.getElementById('moodLabel');
    const hqBtn = document.getElementById('hqBtn');
    const card = document.getElementById('hqCard');

    const RIV_FILE = 'city.riv';
    const RIV_RUNTIME = 'https://cdn.jsdelivr.net/npm/@rive-app/canvas@2.59.0/rive.min.js';
    const RIV_MACHINE = 'City Mode';
    const MOODS = ['night', 'day', 'dusk'];
    const SPLASH_POLL_MS = 120;
    const SPLASH_MAX_MS = 8000;

    let view = null;
    let moodInput = null;
    let mood = 0;
    let splashTimer = 0;

    function label() {
        const next = MOODS[(mood + 1) % MOODS.length];
        moodLabel.textContent = next.charAt(0).toUpperCase() + next.slice(1);
        moodBtn.setAttribute('aria-label', 'Switch the city to ' + next);
        document.body.dataset.mood = MOODS[mood];
    }

    function setMood(value) {
        mood = ((value % MOODS.length) + MOODS.length) % MOODS.length;
        if (moodInput) moodInput.value = mood;
        label();
    }

    label();

    /* The loader stays until the city is on screen. The Rive splash
       is not see-through, so this looks for the lit doors at the base
       of the tower: they are a block of light green at artboard point
       (800, 730). While the splash covers the canvas, that point is
       not green. */
    function sceneShowing() {
        const ctx = canvas.getContext('2d');
        if (!ctx || !canvas.width || !canvas.height) return false;
        const scale = Math.min(canvas.width / 1600, canvas.height / 900);
        const x = Math.round((canvas.width - 1600 * scale) / 2 + 800 * scale);
        const y = Math.round((canvas.height - 900 * scale) / 2 + 728 * scale);
        const size = Math.max(2, Math.round(8 * scale));
        let data = null;
        try {
            data = ctx.getImageData(
                Math.max(0, x - size), Math.max(0, y - size),
                size * 2 + 1, size * 2 + 1
            ).data;
        } catch (err) {
            return false;
        }
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
            if (a > 200 && g > 170 && g > r + 30 && g > b + 20) return true;
        }
        return false;
    }

    function revealWhenReady() {
        const started = Date.now();
        const check = function () {
            if (!moodInput) return;
            if (sceneShowing() || Date.now() - started > SPLASH_MAX_MS) {
                loader.classList.add('done');
                return;
            }
            splashTimer = setTimeout(check, SPLASH_POLL_MS);
        };
        check();
    }

    function stop() {
        clearTimeout(splashTimer);
        moodInput = null;
        canvas.hidden = true;
        loader.classList.add('done');
        fallback.hidden = false;
    }

    function start() {
        const lib = window.rive;
        if (!lib || !lib.Rive) { stop(); return; }

        try {
            view = new lib.Rive({
                src: RIV_FILE,
                canvas: canvas,
                stateMachines: RIV_MACHINE,
                autoplay: true,
                layout: new lib.Layout({
                    fit: lib.Fit.Contain,
                    alignment: lib.Alignment.Center
                }),
                onLoad: function () {
                    const inputs = view.stateMachineInputs(RIV_MACHINE) || [];
                    moodInput = null;
                    for (let i = 0; i < inputs.length; i++) {
                        if (inputs[i].name === 'mood') moodInput = inputs[i];
                    }
                    view.resizeDrawingSurfaceToCanvas();
                    if (moodInput) moodInput.value = mood;
                    revealWhenReady();
                },
                onLoadError: stop
            });
        } catch (err) {
            stop();
            return;
        }

        const fit = function () {
            if (view) view.resizeDrawingSurfaceToCanvas();
        };
        if (typeof ResizeObserver === 'function') {
            new ResizeObserver(fit).observe(canvas);
        } else {
            window.addEventListener('resize', fit);
        }
    }

    moodBtn.addEventListener('click', function () {
        setMood(mood + 1);
    });

    if (card && hqBtn) {
        const close = function () {
            card.hidden = true;
            card.setAttribute('aria-hidden', 'true');
        };
        hqBtn.addEventListener('click', function () {
            card.hidden = false;
            card.setAttribute('aria-hidden', 'false');
        });
        card.querySelector('[data-close]').addEventListener('click', close);
        window.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') close();
        });
    }

    if (window.rive && window.rive.Rive) { start(); return; }
    const tag = document.createElement('script');
    tag.src = RIV_RUNTIME;
    tag.async = true;
    tag.onload = start;
    tag.onerror = stop;
    document.head.appendChild(tag);
})();
