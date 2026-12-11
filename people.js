/* ============================================================
   CodeVent Labs — the person beside the lesson

   One character, built from the reference picture: brown swoop
   hair, big eyes, pink cheeks, blue hoodie, green </> book,
   teal trousers and black shoes. The build is slim, not chubby.

   The figure is a small rig of named groups (the "bones"):
   person > torso > head, arms, legs, book. The groups sit on
   joint pivots in people.css, so every move bends at a joint
   the way a Rive bone tree does.

   States:
     waiting  the learner is thinking; the person breathes,
              blinks, looks at the book and sways;
     right    the learner is correct; thumbs-up, book lifts,
              happy eyes, sparkles;
     oops     the learner is wrong; surprised gasp, hands up,
              book slips.

   script.js already adds .right and .oops to #mascotLayer and
   fills the bubble. This file does not touch that code: it
   draws the person, adds the waiting state on the question
   screen, and clears a held reaction for the next question.

   The joint pivots below match the bone set of kid.riv (hips,
   spine, neck, two shoulders, two elbows, the book). The site
   first draws this SVG, then loads kid.riv with the Rive canvas
   runtime. When the Rive scene reports that it is ready, the
   canvas replaces the SVG. If the file or the runtime does not
   load, the SVG stays and the character still moves.
   ============================================================ */
(function () {
    'use strict';

    const layer = document.getElementById('mascotLayer');
    if (!layer) return;

    const figure = layer.querySelector('.mascot-figure');
    const bubble = document.getElementById('mascotBubble');
    const player = document.getElementById('player');
    const playerBody = document.getElementById('playerBody');
    if (!figure || !bubble || !player || !playerBody) return;

    /* ---------- the palette from the picture ---------- */
    const C = {
        skin: '#F8CBA6',
        skinDark: '#E4AE86',
        hair: '#4A2C1B',
        hairDark: '#3A2214',
        hoodie: '#1BA8F0',
        hoodieDark: '#1589C7',
        pants: '#1FA294',
        shoe: '#2B2B31',
        sole: '#F3F3F1',
        book: '#38A82C',
        bookTop: '#5CC44A',
        blush: '#F79AA0',
        eye: '#2A211A',
        brow: '#5A3A24',
        mouth: '#8C4A34',
        mouthIn: '#7A3A2E',
        spark: '#FFD43B',
        mark: '#FF9600'
    };

    /* ---------- the character ---------- */
    function personSvg() {
        return `
<svg class="mascot-svg" viewBox="0 0 300 300" focusable="false" aria-hidden="true">
    <ellipse class="cv-shadow" cx="150" cy="292" rx="58" ry="8" fill="#0F172A" opacity="0.13"/>

    <g class="cv-person">

        <!-- bones: legs, feet -->
        <g class="cv-legs">
            <rect x="128" y="212" width="21" height="70" rx="10.5" fill="${C.pants}"/>
            <rect x="151" y="212" width="21" height="70" rx="10.5" fill="${C.pants}"/>
            <g class="cv-shoe-l">
                <rect x="122" y="266" width="33" height="24" rx="11" fill="${C.shoe}"/>
                <rect x="125" y="279" width="27" height="8" rx="4" fill="${C.sole}"/>
            </g>
            <g class="cv-shoe-r">
                <rect x="147" y="266" width="33" height="24" rx="11" fill="${C.shoe}"/>
                <rect x="150" y="279" width="27" height="8" rx="4" fill="${C.sole}"/>
            </g>
        </g>

        <!-- everything above the hips sits 12 up, so the legs read as legs -->
        <g class="cv-upper" transform="translate(0,-12)">

        <!-- bone: spine / torso -->
        <g class="cv-torso">
            <rect x="113" y="152" width="74" height="88" rx="26" fill="${C.hoodie}"/>
            <path d="M124 162 Q150 178 176 162 Q150 150 124 162 Z" fill="${C.hoodieDark}"/>
            <path d="M134 234 H166" stroke="${C.hoodieDark}" stroke-width="5" stroke-linecap="round" opacity="0.45"/>
            <path d="M140 168 V182" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
            <path d="M160 168 V182" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
            <circle cx="140" cy="185" r="3" fill="#FFFFFF"/>
            <circle cx="160" cy="185" r="3" fill="#FFFFFF"/>
        </g>

        <!-- the book the person holds, on its own bone -->
        <g class="cv-book">
            <rect x="116" y="188" width="68" height="54" rx="9" fill="${C.book}"/>
            <path d="M120 196 H180" stroke="${C.bookTop}" stroke-width="6" stroke-linecap="round"/>
            <g fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
                <path d="M142 208 L130 218 L142 228"/>
                <path d="M154 206 L148 230"/>
                <path d="M162 208 L174 218 L162 228"/>
            </g>
        </g>

        <!-- bone: neck + head -->
        <g class="cv-head">
            <ellipse cx="150" cy="96" rx="62" ry="60" fill="${C.hairDark}"/>
            <circle cx="92" cy="118" r="10.5" fill="${C.skin}"/>
            <circle cx="208" cy="118" r="10.5" fill="${C.skin}"/>
            <ellipse cx="150" cy="98" rx="58" ry="57" fill="${C.skin}"/>

            <g fill="none" stroke="${C.brow}" stroke-width="5" stroke-linecap="round">
                <path class="cv-brow" d="M110 88 Q122 82 136 87"/>
                <path class="cv-brow" d="M164 87 Q178 82 190 88"/>
            </g>

            <g class="cv-eyes-normal">
                <g class="cv-eye">
                    <ellipse cx="126" cy="112" rx="15" ry="17.5" fill="${C.eye}"/>
                    <circle cx="120" cy="105" r="5.2" fill="#FFFFFF"/>
                    <circle cx="132" cy="120" r="2.1" fill="#FFFFFF"/>
                </g>
                <g class="cv-eye">
                    <ellipse cx="174" cy="112" rx="15" ry="17.5" fill="${C.eye}"/>
                    <circle cx="168" cy="105" r="5.2" fill="#FFFFFF"/>
                    <circle cx="180" cy="120" r="2.1" fill="#FFFFFF"/>
                </g>
            </g>

            <g class="cv-eyes-happy" fill="none" stroke="${C.eye}" stroke-width="6" stroke-linecap="round">
                <path d="M112 113 Q126 100 140 113"/>
                <path d="M160 113 Q174 100 188 113"/>
            </g>

            <path d="M150 124 Q146 130 150 131" fill="none" stroke="${C.skinDark}" stroke-width="3.5" stroke-linecap="round"/>
            <ellipse cx="106" cy="132" rx="12" ry="7.5" fill="${C.blush}" opacity="0.75"/>
            <ellipse cx="194" cy="132" rx="12" ry="7.5" fill="${C.blush}" opacity="0.75"/>

            <path class="cv-smile" d="M138 140 Q150 149 162 140" fill="none"
                  stroke="${C.mouth}" stroke-width="5" stroke-linecap="round"/>
            <path class="cv-smile-big" d="M132 138 Q150 162 168 138 Q150 147 132 138 Z" fill="${C.mouth}"/>
            <ellipse class="cv-mouth-o" cx="150" cy="143" rx="8" ry="10" fill="${C.mouthIn}"/>

            <path d="M92 100 C89 60 114 34 150 34 C186 34 211 60 208 100
                     C202 96 197 88 194 78 C183 92 170 97 156 92
                     C147 89 141 82 136 74 C126 83 108 92 92 100 Z" fill="${C.hair}"/>
        </g>

        <!-- bones: arms, hands. Drawn after the book and the head,
             so the hands stay on top of the book and show when
             they fly up. -->
        <g class="cv-arm cv-arm-l">
            <path d="M120 172 Q106 192 112 214" fill="none" stroke="${C.hoodieDark}" stroke-width="22" stroke-linecap="round"/>
            <circle class="cv-hand" cx="113" cy="217" r="12" fill="${C.skin}"/>
        </g>
        <g class="cv-arm cv-arm-r">
            <path d="M180 172 Q194 192 188 214" fill="none" stroke="${C.hoodieDark}" stroke-width="22" stroke-linecap="round"/>
            <circle class="cv-hand" cx="187" cy="217" r="12" fill="${C.skin}"/>
        </g>

        <!-- the thumbs-up hand, shown only on a right answer -->
        <g class="cv-thumbs">
            <path d="M180 172 Q212 164 220 146" fill="none" stroke="${C.hoodieDark}" stroke-width="22" stroke-linecap="round"/>
            <rect x="208" y="104" width="27" height="36" rx="13" fill="${C.skin}"/>
            <rect x="217" y="90" width="13" height="26" rx="6.5" fill="${C.skin}"/>
            <path d="M213 121 H230" stroke="${C.skinDark}" stroke-width="3" stroke-linecap="round" opacity="0.5"/>
            <path d="M213 130 H230" stroke="${C.skinDark}" stroke-width="3" stroke-linecap="round" opacity="0.35"/>
        </g>

        <g transform="translate(262,62)">
            <path class="cv-spark cv-spark-a" d="M0 -10 L2.8 -2.8 L10 0 L2.8 2.8 L0 10 L-2.8 2.8 L-10 0 L-2.8 -2.8 Z" fill="${C.spark}"/>
        </g>
        <g transform="translate(202,44)">
            <path class="cv-spark cv-spark-b" d="M0 -8 L2.2 -2.2 L8 0 L2.2 2.2 L0 8 L-2.2 2.2 L-8 0 L-2.2 -2.2 Z" fill="#FFC800"/>
        </g>
        <g transform="translate(50,104)">
            <path class="cv-spark cv-spark-c" d="M0 -8 L2.2 -2.2 L8 0 L2.2 2.2 L0 8 L-2.2 2.2 L-8 0 L-2.2 -2.2 Z" fill="${C.spark}"/>
        </g>

        <g transform="translate(250,88)">
            <g class="cv-surprise cv-surprise-a">
                <rect x="-4" y="-24" width="8" height="26" rx="4" fill="${C.mark}"/>
                <circle cx="0" cy="10" r="4.5" fill="${C.mark}"/>
            </g>
        </g>
        <g transform="translate(44,92)">
            <g class="cv-surprise cv-surprise-b">
                <rect x="-3.5" y="-19" width="7" height="21" rx="3.5" fill="${C.mark}"/>
                <circle cx="0" cy="8" r="4" fill="${C.mark}"/>
            </g>
        </g>
        </g>
    </g>
</svg>`;
    }

    figure.innerHTML = personSvg();

    /* ---------- kid.riv ----------
       The Rive file holds the same rig with real bones, three
       animations (waiting, right, oops) in "State Machine 1",
       and one number input, mood: 0 waits, 1 cheers, 2 gasps.
       The runtime comes from a CDN, so it can fail. The SVG is
       already on screen and stays until Rive says it is ready. */
    const RIV_FILE = 'kid.riv';
    const RIV_RUNTIME = 'https://cdn.jsdelivr.net/npm/@rive-app/canvas@2.59.0/rive.min.js';
    const RIV_MACHINE = 'State Machine 1';
    const SPLASH_POLL_MS = 100;
    const SPLASH_MAX_MS = 8000;

    let moodInput = null;
    let moodTimer = 0;
    let splashTimer = 0;

    /* A file made on the free Rive plan starts with a Rive splash over
       the whole canvas. The person's box is mostly see-through, so a
       canvas with clear pixels next to drawn ones holds the scene and
       not the splash. The poll below waits for that frame instead of
       guessing a time. */
    function canvasIsScene(canvas) {
        const ctx = canvas.getContext('2d');
        if (!ctx || !canvas.width || !canvas.height) return false;
        let data = null;
        try {
            data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        } catch (err) {
            return false;
        }
        let clear = 0;
        let total = 0;
        for (let i = 3; i < data.length; i += 4 * 29) {
            total++;
            if (data[i] < 10) clear++;
        }
        if (!total) return false;
        const share = clear / total;
        return share > 0.4 && share < 0.95;
    }

    function revealWhenReady(canvas) {
        const started = Date.now();
        const check = function () {
            if (!moodInput) return;
            if (canvasIsScene(canvas) || Date.now() - started > SPLASH_MAX_MS) {
                figure.classList.add('riv');
                return;
            }
            splashTimer = setTimeout(check, SPLASH_POLL_MS);
        };
        check();
    }

    function currentMood() {
        if (!layer.classList.contains('show')) return 0;
        if (layer.classList.contains('right')) return 1;
        if (layer.classList.contains('oops')) return 2;
        return 0;
    }

    /* A reaction plays once, then the machine goes back to waiting
       on its own. The input goes back to 0 as well: if it stayed at
       1 or 2 the machine would enter the reaction again at once. */
    function driveMood() {
        const input = moodInput;
        if (!input) return;
        const want = currentMood();
        if (input.value === want) return;
        input.value = want;
        clearTimeout(moodTimer);
        if (want) moodTimer = setTimeout(function () { input.value = 0; }, 1700);
    }

    function startRive() {
        const lib = window.rive;
        if (!lib || !lib.Rive) return;

        const canvas = document.createElement('canvas');
        canvas.className = 'mascot-riv';
        canvas.setAttribute('aria-hidden', 'true');
        figure.appendChild(canvas);

        let view = null;
        const drop = function () {
            moodInput = null;
            clearTimeout(splashTimer);
            canvas.remove();
            figure.classList.remove('riv');
        };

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
                    driveMood();
                    /* Keep the SVG in front until the scene's own frames
                       show, then hand the box to the canvas. */
                    clearTimeout(splashTimer);
                    revealWhenReady(canvas);
                },
                onLoadError: drop
            });
        } catch (err) {
            drop();
            return;
        }

        /* The box changes with the screen width, so the drawing
           surface follows it. */
        const fit = function () {
            if (view) view.resizeDrawingSurfaceToCanvas();
        };
        if (typeof ResizeObserver === 'function') {
            new ResizeObserver(fit).observe(figure);
        } else {
            window.addEventListener('resize', fit);
        }
    }

    function loadRive() {
        if (window.rive && window.rive.Rive) { startRive(); return; }
        const tag = document.createElement('script');
        tag.src = RIV_RUNTIME;
        tag.async = true;
        tag.onload = startRive;
        document.head.appendChild(tag);
    }

    loadRive();

    /* ---------- states ---------- */
    const WAITING_LINES = ['Take your time.', 'No rush.', 'Think it through.', 'Ready when you are.'];
    let line = -1;

    /* classList writes the class attribute even when the class is already
       gone, and that fires the observer again. Only touch what changes. */
    function dropClasses(el, names) {
        const present = names.filter(n => el.classList.contains(n));
        if (present.length) el.classList.remove.apply(el.classList, present);
    }

    function addClasses(el, names) {
        const missing = names.filter(n => !el.classList.contains(n));
        if (missing.length) el.classList.add.apply(el.classList, missing);
    }

    function hidePerson() {
        dropClasses(layer, ['show', 'waiting', 'right', 'oops', 'pose']);
    }

    function wait() {
        if (layer.classList.contains('waiting')) return;
        dropClasses(layer, ['pose', 'right', 'oops']);
        addClasses(layer, ['show', 'waiting']);
        line = (line + 1) % WAITING_LINES.length;
        bubble.textContent = WAITING_LINES[line];
    }

    function questionOnScreen() {
        return !!playerBody.querySelector('.p-question');
    }

    function syncClasses() {
        if (player.classList.contains('hidden')) {
            hidePerson();
            return;
        }
        /* A reaction the player is showing stays until the next question. */
        if (layer.classList.contains('right') || layer.classList.contains('oops')) {
            dropClasses(layer, ['waiting']);
            return;
        }
        if (questionOnScreen()) wait();
        else if (layer.classList.contains('waiting')) hidePerson();
    }

    /* The classes pick the state; the Rive input follows them. */
    function sync() {
        syncClasses();
        driveMood();
    }

    /* A new question clears the mark from the last answer. */
    function questionChanged() {
        if (questionOnScreen() && (layer.classList.contains('right') || layer.classList.contains('oops'))) {
            dropClasses(layer, ['pose', 'right', 'oops']);
        }
        sync();
    }

    if (typeof MutationObserver === 'function') {
        new MutationObserver(sync).observe(layer, { attributes: true, attributeFilter: ['class'] });
        new MutationObserver(sync).observe(player, { attributes: true, attributeFilter: ['class'] });
        new MutationObserver(questionChanged).observe(playerBody, { childList: true });
    }

    sync();
})();
