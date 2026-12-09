/* ============================================================
   CodeVent Labs — the people beside the lesson

   Builds a Duolingo-style character into the mascot slot and
   drives three states:

     waiting  the learner is thinking; the person waits, blinks,
              breathes and glances at the answers;
     right    the learner is correct; a thumbs-up pops up;
     wrong    the learner is wrong; a surprised gasp, hands up.

   script.js already adds .right and .oops to #mascotLayer and
   fills the bubble. This file does not touch that code: it
   replaces the old robot art, adds the waiting state on the
   question screen, and clears a held reaction when the next
   question arrives.

   The same scene is a state machine in the Rive project
   (rive-mascot/scene.rml). A .riv needs a signed-in Rive
   account to export, so the site ships this SVG + CSS version.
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

    /* ---------- who is standing there ---------- */
    const PERSONAS = [
        {
            id: 'maya', style: 'bob',
            skin: '#F4C7A1', skinDark: '#E0AE87',
            hair: '#3B2A2A', hairBack: '#2C1E1E',
            shirt: '#1CB0F6', shirtDark: '#149FE0',
            pants: '#33405E', shoe: '#222C44'
        },
        {
            id: 'sam', style: 'short',
            skin: '#E0A374', skinDark: '#C98C60',
            hair: '#241C1A', hairBack: '#1A1312',
            shirt: '#FF9600', shirtDark: '#E88600',
            pants: '#3E3A52', shoe: '#2A2740'
        },
        {
            id: 'nina', style: 'bun',
            skin: '#F8D6B8', skinDark: '#E4BE9C',
            hair: '#6B3F2A', hairBack: '#57311F',
            shirt: '#CE82FF', shirtDark: '#B763F0',
            pants: '#33405E', shoe: '#242C44'
        }
    ];

    /* Same face stays for the whole session, so a reload is not a
       different stranger. */
    function choosePersona() {
        try {
            const saved = sessionStorage.getItem('cvPersona');
            const found = PERSONAS.find(p => p.id === saved);
            if (found) return found;
            const pick = PERSONAS[Math.floor(Math.random() * PERSONAS.length)];
            sessionStorage.setItem('cvPersona', pick.id);
            return pick;
        } catch (err) {
            return PERSONAS[0];
        }
    }

    /* ---------- hair ---------- */
    function hairBack(p) {
        if (p.style === 'bun') {
            return `<circle cx="150" cy="34" r="21" fill="${p.hairBack}"/>` +
                   `<ellipse cx="150" cy="104" rx="60" ry="61" fill="${p.hairBack}"/>`;
        }
        return `<ellipse cx="150" cy="102" rx="63" ry="64" fill="${p.hairBack}"/>`;
    }

    function hairFront(p) {
        if (p.style === 'short') {
            return `<path d="M94 104 C94 64 118 42 150 42 C182 42 206 64 206 104
                              C198 94 193 80 188 70 C172 82 152 86 136 80
                              C122 75 114 66 110 62 C102 72 97 90 94 104 Z" fill="${p.hair}"/>`;
        }

        const fringe = `<path d="M94 106 C94 66 118 42 150 42 C182 42 206 66 206 106
                                 C199 98 193 86 190 74 C176 82 164 86 150 86
                                 C136 86 124 82 110 74 C107 86 101 98 94 106 Z" fill="${p.hair}"/>`;

        if (p.style === 'bob') {
            return fringe +
                `<path d="M92 100 C85 122 87 143 96 160 L113 160 C104 143 101 120 104 100 Z" fill="${p.hair}"/>` +
                `<path d="M208 100 C215 122 213 143 204 160 L187 160 C196 143 199 120 196 100 Z" fill="${p.hair}"/>`;
        }

        return fringe;   // bun: the bun sits behind the head
    }

    /* ---------- the character ---------- */
    function personSvg(p) {
        return `
<svg class="mascot-svg" viewBox="0 0 300 300" focusable="false" aria-hidden="true">
    <ellipse cx="150" cy="292" rx="66" ry="9" fill="#0F172A" opacity="0.14"/>

    <g class="cv-person">
        <rect x="124" y="244" width="21" height="40" rx="10" fill="${p.pants}"/>
        <rect x="155" y="244" width="21" height="40" rx="10" fill="${p.pants}"/>
        <rect x="113" y="272" width="39" height="18" rx="9" fill="${p.shoe}"/>
        <rect x="148" y="272" width="39" height="18" rx="9" fill="${p.shoe}"/>

        <rect x="136" y="150" width="28" height="24" rx="11" fill="${p.skinDark}"/>

        <rect x="94" y="162" width="112" height="98" rx="46" fill="${p.shirt}"/>
        <path d="M132 168 Q150 184 168 168" fill="none" stroke="${p.shirtDark}" stroke-width="6" stroke-linecap="round"/>
        <path d="M128 236 H172" fill="none" stroke="${p.shirtDark}" stroke-width="5" stroke-linecap="round" opacity="0.45"/>

        <!-- Arms in front of the body, so raised hands stay visible. -->
        <g class="cv-arm cv-arm-l">
            <rect x="76" y="174" width="22" height="66" rx="11" fill="${p.shirtDark}"/>
            <circle cx="87" cy="243" r="12" fill="${p.skin}"/>
        </g>
        <g class="cv-arm cv-arm-r">
            <rect x="202" y="174" width="22" height="66" rx="11" fill="${p.shirtDark}"/>
            <circle cx="213" cy="243" r="12" fill="${p.skin}"/>
        </g>

        <g class="cv-head">
            ${hairBack(p)}
            <circle cx="94" cy="118" r="11" fill="${p.skin}"/>
            <circle cx="206" cy="118" r="11" fill="${p.skin}"/>
            <ellipse cx="150" cy="106" rx="57" ry="59" fill="${p.skin}"/>
            ${hairFront(p)}

            <g fill="none" stroke="#3A2B24" stroke-width="5.5" stroke-linecap="round">
                <path class="cv-brow" d="M113 95 Q127 88 141 94"/>
                <path class="cv-brow" d="M159 94 Q173 88 187 95"/>
            </g>

            <g class="cv-eyes-normal">
                <g class="cv-eye">
                    <ellipse cx="128" cy="116" rx="12.5" ry="14.5" fill="#FFFFFF"/>
                    <circle class="cv-pupil" cx="129" cy="119" r="5.8" fill="#2C2A3A"/>
                    <circle cx="131" cy="116" r="2.2" fill="#FFFFFF"/>
                </g>
                <g class="cv-eye">
                    <ellipse cx="172" cy="116" rx="12.5" ry="14.5" fill="#FFFFFF"/>
                    <circle class="cv-pupil" cx="173" cy="119" r="5.8" fill="#2C2A3A"/>
                    <circle cx="175" cy="116" r="2.2" fill="#FFFFFF"/>
                </g>
            </g>

            <g class="cv-eyes-happy" fill="none" stroke="#2C2A3A" stroke-width="6" stroke-linecap="round">
                <path d="M115 118 Q128 103 141 118"/>
                <path d="M159 118 Q172 103 185 118"/>
            </g>

            <path d="M150 120 Q145 131 151 132" fill="none" stroke="${p.skinDark}" stroke-width="4" stroke-linecap="round"/>
            <ellipse cx="108" cy="133" rx="10" ry="6.5" fill="#FF8A8A" opacity="0.35"/>
            <ellipse cx="192" cy="133" rx="10" ry="6.5" fill="#FF8A8A" opacity="0.35"/>

            <path class="cv-smile" d="M134 145 Q150 157 166 145" fill="none"
                  stroke="#8A4A3B" stroke-width="5.5" stroke-linecap="round"/>
            <path class="cv-smile-big" d="M130 143 Q150 168 170 143 Q150 152 130 143 Z" fill="#8A4A3B"/>
            <ellipse class="cv-mouth-o" cx="150" cy="151" rx="8.5" ry="11" fill="#7A3A32"/>
        </g>

        <g class="cv-thumbs">
            <path d="M206 190 Q236 178 238 150" fill="none" stroke="${p.shirt}" stroke-width="24" stroke-linecap="round"/>
            <rect x="238" y="82" width="15" height="34" rx="7.5" fill="${p.skin}"/>
            <rect x="222" y="98" width="34" height="44" rx="16" fill="${p.skin}"/>
            <path d="M229 114 H250" stroke="${p.skinDark}" stroke-width="3" stroke-linecap="round" opacity="0.5"/>
            <path d="M229 124 H250" stroke="${p.skinDark}" stroke-width="3" stroke-linecap="round" opacity="0.35"/>
        </g>

        <g transform="translate(270,58)">
            <path class="cv-spark cv-spark-a" d="M0 -10 L2.8 -2.8 L10 0 L2.8 2.8 L0 10 L-2.8 2.8 L-10 0 L-2.8 -2.8 Z" fill="#FFD43B"/>
        </g>
        <g transform="translate(208,46)">
            <path class="cv-spark cv-spark-b" d="M0 -8 L2.2 -2.2 L8 0 L2.2 2.2 L0 8 L-2.2 2.2 L-8 0 L-2.2 -2.2 Z" fill="#FFC800"/>
        </g>
        <g transform="translate(58,112)">
            <path class="cv-spark cv-spark-c" d="M0 -8 L2.2 -2.2 L8 0 L2.2 2.2 L0 8 L-2.2 2.2 L-8 0 L-2.2 -2.2 Z" fill="#FFD43B"/>
        </g>

        <g transform="translate(254,88)">
            <g class="cv-surprise cv-surprise-a">
                <rect x="-4" y="-24" width="8" height="26" rx="4" fill="#FF9600"/>
                <circle cx="0" cy="10" r="4.5" fill="#FF9600"/>
            </g>
        </g>
        <g transform="translate(46,96)">
            <g class="cv-surprise cv-surprise-b">
                <rect x="-3.5" y="-19" width="7" height="21" rx="3.5" fill="#FF9600"/>
                <circle cx="0" cy="8" r="4" fill="#FF9600"/>
            </g>
        </g>
    </g>
</svg>`;
    }

    figure.innerHTML = personSvg(choosePersona());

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

    function sync() {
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
