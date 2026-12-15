/* ============================================================
   CodeVent Labs — the fun layer for the Courses page

   Small, safe extras that make the course feel like a game:

   * sound effects made in the browser (Web Audio, no files):
     a chime for a right answer, a soft thud for a wrong one, a
     little tune for a finished lesson, a sparkle for a chest;
   * a combo badge: "3 in a row!" grows hotter as the run goes on,
     and every answer past the second adds a bonus XP point;
   * a paper burst (canvas confetti) when a lesson is done;
   * stat pops: XP and gems bounce and float a "+15 XP" label,
     hearts shake when one is lost;
   * a sound switch in the stats bar, remembered on this device.

   Nothing here is required for the course to work. Every entry
   point checks for its element and returns quietly if it is gone,
   and all motion is skipped for people who ask for less motion.
   ============================================================ */
(function () {
    'use strict';

    const REDUCED = !!(window.matchMedia
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    /* ---------- sound ---------- */

    const SOUND_KEY = 'cvl_sound';
    let soundOn = true;
    try {
        soundOn = localStorage.getItem(SOUND_KEY) !== 'off';
    } catch (err) { /* private mode: just keep the default */ }

    let audioCtx = null;
    let master = null;

    function audio() {
        if (audioCtx) return audioCtx;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
            audioCtx = new AC();
            master = audioCtx.createGain();
            master.gain.value = 0.45;
            master.connect(audioCtx.destination);
        } catch (err) {
            audioCtx = null;
        }
        return audioCtx;
    }

    function note(freq, delay, duration, type, peak) {
        const ctx = audio();
        if (!ctx || !master) return;
        const t0 = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'triangle';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + duration + 0.03);
    }

    function slide(from, to, delay, duration, type, peak) {
        const ctx = audio();
        if (!ctx || !master) return;
        const t0 = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'sawtooth';
        osc.frequency.setValueAtTime(from, t0);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + duration);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + duration + 0.03);
    }

    function play(kind) {
        if (!soundOn) return;
        const ctx = audio();
        if (!ctx) return;
        if (ctx.state === 'suspended') {
            try { ctx.resume(); } catch (err) { /* ignore */ }
        }
        if (kind === 'click') {
            note(880, 0, 0.05, 'triangle', 0.05);
        } else if (kind === 'correct') {
            note(659.25, 0, 0.12, 'triangle', 0.12);   // E5
            note(880, 0.08, 0.18, 'triangle', 0.12);   // A5
        } else if (kind === 'combo') {
            note(659.25, 0, 0.1, 'triangle', 0.11);
            note(880, 0.07, 0.12, 'triangle', 0.11);
            note(1174.66, 0.14, 0.22, 'triangle', 0.1); // D6
        } else if (kind === 'wrong') {
            slide(300, 170, 0, 0.22, 'sawtooth', 0.06);
        } else if (kind === 'finish') {
            [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
                note(f, i * 0.09, 0.3, 'triangle', 0.12);
            });
            note(1318.5, 0.38, 0.45, 'triangle', 0.08);
        } else if (kind === 'chest') {
            [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
                note(f, i * 0.07, 0.22, 'triangle', 0.1);
            });
        }
    }

    /* Browsers keep audio locked until the first tap or key press. */
    function unlock() {
        const ctx = audio();
        if (ctx && ctx.state === 'suspended') {
            try { ctx.resume(); } catch (err) { /* ignore */ }
        }
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
    }
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    const soundBtn = document.getElementById('soundBtn');
    function renderSound() {
        if (!soundBtn) return;
        soundBtn.setAttribute('aria-pressed', String(soundOn));
        soundBtn.classList.toggle('muted', !soundOn);
        soundBtn.title = soundOn ? 'Sound effects on' : 'Sound effects off';
        const label = soundBtn.querySelector('.sound-label');
        if (label) label.textContent = soundOn ? 'sound on' : 'sound off';
    }
    if (soundBtn) {
        soundBtn.addEventListener('click', () => {
            soundOn = !soundOn;
            try { localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off'); } catch (err) { /* ignore */ }
            renderSound();
            if (soundOn) play('click');
        });
        renderSound();
    }

    /* A quiet tick for ordinary buttons. The big moments (right, wrong,
       finish) play their own sounds from Fun.* so nothing plays twice. */
    document.addEventListener('click', (event) => {
        const button = event.target.closest('button, .node');
        if (!button) return;
        if (button === soundBtn) return;
        if (button.id === 'playerAction') return;
        play('click');
    });

    /* ---------- confetti ---------- */

    const COLOURS = ['#58cc02', '#1cb0f6', '#ffc800', '#ce82ff', '#ff4b4b', '#ffffff'];
    let confettiCanvas = null;
    let confettiCtx = null;
    let confettiPieces = [];
    let confettiFrame = 0;

    function makeCanvas() {
        if (confettiCanvas) return confettiCanvas;
        confettiCanvas = document.createElement('canvas');
        confettiCanvas.className = 'confetti-canvas';
        confettiCanvas.setAttribute('aria-hidden', 'true');
        document.body.appendChild(confettiCanvas);
        confettiCtx = confettiCanvas.getContext('2d');
        return confettiCanvas;
    }

    function seedPieces(strength) {
        const W = window.innerWidth;
        const H = window.innerHeight;
        const pieces = [];
        const count = Math.round(150 * strength);

        for (let i = 0; i < count; i += 1) {
            const side = i % 3;
            let x, y, vx, vy;
            if (side === 0) {          // burst from the lower left
                x = -10;
                y = H * (0.55 + Math.random() * 0.45);
                vx = 340 + Math.random() * 620;
                vy = -(520 + Math.random() * 760);
            } else if (side === 1) {   // burst from the lower right
                x = W + 10;
                y = H * (0.55 + Math.random() * 0.45);
                vx = -(340 + Math.random() * 620);
                vy = -(520 + Math.random() * 760);
            } else {                   // rain from the top
                x = Math.random() * W;
                y = -20 - Math.random() * 120;
                vx = (Math.random() - 0.5) * 240;
                vy = 120 + Math.random() * 260;
            }
            pieces.push({
                x, y, vx, vy,
                size: 6 + Math.random() * 9,
                turn: (Math.random() - 0.5) * 12,
                angle: Math.random() * Math.PI * 2,
                wobble: Math.random() * Math.PI * 2,
                colour: COLOURS[i % COLOURS.length],
                round: i % 5 === 0
            });
        }
        return pieces;
    }

    function drawConfetti(dt) {
        const canvas = confettiCanvas;
        const ctx = confettiCtx;
        if (!canvas || !ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const dpr = canvas.width / window.innerWidth || 1;
        const gravity = 1500;
        const drag = 0.992;
        let alive = 0;

        confettiPieces.forEach((p) => {
            p.vy += gravity * dt;
            p.vx *= drag;
            p.vy *= Math.min(1, 1.05 - dt * 0.3);
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.angle += p.turn * dt;
            p.wobble += dt * 9;

            if (p.y > window.innerHeight + 40) return;
            alive += 1;

            ctx.save();
            ctx.translate(p.x * dpr, p.y * dpr);
            ctx.rotate(p.angle);
            ctx.fillStyle = p.colour;
            if (p.round) {
                ctx.beginPath();
                ctx.arc(0, 0, (p.size * dpr) / 2, 0, Math.PI * 2);
                ctx.fill();
            } else {
                const squash = 0.35 + Math.abs(Math.cos(p.wobble)) * 0.65;
                ctx.fillRect(
                    -(p.size * dpr) / 2,
                    -(p.size * dpr * squash) / 2,
                    p.size * dpr,
                    p.size * dpr * squash
                );
            }
            ctx.restore();
        });

        return alive;
    }

    function celebrate(strength) {
        if (REDUCED) return;
        if (!confettiCtx && !makeCanvas()) return;

        confettiCanvas.width = Math.round(window.innerWidth * Math.min(window.devicePixelRatio || 1, 2));
        confettiCanvas.height = Math.round(window.innerHeight * Math.min(window.devicePixelRatio || 1, 2));
        confettiCanvas.classList.add('show');
        confettiPieces = seedPieces(strength || 1);

        let last = performance.now();
        let elapsed = 0;

        if (confettiFrame) cancelAnimationFrame(confettiFrame);

        function step(now) {
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            elapsed += dt;

            const alive = drawConfetti(dt) || 0;

            if (alive > 0 && elapsed < 3.2) {
                confettiFrame = requestAnimationFrame(step);
            } else {
                confettiFrame = 0;
                if (confettiCtx) confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
                confettiCanvas.classList.remove('show');
            }
        }

        confettiFrame = requestAnimationFrame(step);
    }

    /* ---------- the combo badge ---------- */

    const combos = [
        { at: 7, word: 'UNSTOPPABLE!' },
        { at: 5, word: 'ON FIRE!' },
        { at: 3, word: 'HAT TRICK!' },
        { at: 2, word: 'NICE!' }
    ];

    function comboBadge() {
        return document.getElementById('comboBadge');
    }

    function showCombo(combo) {
        const badge = comboBadge();
        if (!badge) return;
        if (combo < 2) {
            badge.hidden = true;
            badge.classList.remove('pop');
            return;
        }
        const word = (combos.find((c) => combo >= c.at) || combos[combos.length - 1]).word;
        badge.innerHTML = '';
        const fire = document.createElement('span');
        fire.className = 'combo-fire';
        fire.textContent = '\uD83D\uDD25';
        const count = document.createElement('b');
        count.textContent = combo + ' in a row';
        const tag = document.createElement('span');
        tag.className = 'combo-word';
        tag.textContent = word;
        badge.appendChild(fire);
        badge.appendChild(count);
        badge.appendChild(tag);
        badge.hidden = false;
        badge.classList.remove('pop');
        void badge.offsetWidth;
        badge.classList.add('pop');
    }

    function hideCombo() {
        const badge = comboBadge();
        if (!badge) return;
        badge.hidden = true;
        badge.classList.remove('pop');
    }

    function shakeBody() {
        if (REDUCED) return;
        const body = document.getElementById('playerBody');
        if (!body) return;
        body.classList.remove('shake');
        void body.offsetWidth;
        body.classList.add('shake');
    }

    /* ---------- stat pops and floating rewards ---------- */

    function bump(pill, cls) {
        if (!pill || REDUCED) return;
        pill.classList.remove(cls);
        void pill.offsetWidth;
        pill.classList.add(cls);
        window.setTimeout(() => pill.classList.remove(cls), 700);
    }

    function floatReward(pill, text) {
        if (!pill || REDUCED) return;
        /* The lesson player covers the stats bar, so a float there
           would be hidden. The player has its own result screen. */
        const player = document.getElementById('player');
        if (player && !player.classList.contains('hidden')) return;

        const rect = pill.getBoundingClientRect();
        const label = document.createElement('span');
        label.className = 'float-reward';
        label.textContent = text;
        label.style.left = (rect.left + rect.width / 2) + 'px';
        label.style.top = (rect.top - 4) + 'px';
        document.body.appendChild(label);
        window.setTimeout(() => label.remove(), 1100);
    }

    function watchStats() {
        const ids = { xp: 'statXP', gems: 'statGems', hearts: 'statHearts' };
        const els = {};
        const last = {};
        Object.keys(ids).forEach((key) => {
            els[key] = document.getElementById(ids[key]);
            last[key] = els[key] ? els[key].textContent : '';
        });

        const observer = new MutationObserver(() => {
            Object.keys(ids).forEach((key) => {
                const el = els[key];
                if (!el) return;
                const now = el.textContent;
                if (now === last[key]) return;
                const before = parseFloat(last[key]);
                const after = parseFloat(now);
                last[key] = now;
                if (Number.isNaN(before) || Number.isNaN(after)) return;

                const pill = el.closest('.stat-pill');
                if (key === 'hearts') {
                    if (after < before) bump(pill, 'shake');
                    else if (after > before) bump(pill, 'bump');
                } else if (after > before) {
                    bump(pill, 'bump');
                    const gain = Math.round(after - before);
                    const unit = key === 'xp' ? ' XP' : ' gems';
                    floatReward(pill, '+' + gain + unit);
                }
            });
        });

        Object.values(els).forEach((el) => {
            if (el) observer.observe(el, { childList: true, characterData: true, subtree: true });
        });
    }

    /* ---------- what script.js calls ---------- */

    function right(combo) {
        play(combo >= 3 ? 'combo' : 'correct');
        showCombo(combo);
    }

    function wrong() {
        play('wrong');
        hideCombo();
        shakeBody();
    }

    function finish(run) {
        play('finish');
        celebrate(1);
        hideCombo();
        const icon = document.querySelector('#player .p-icon');
        if (icon && !REDUCED) {
            icon.classList.remove('pop');
            void icon.offsetWidth;
            icon.classList.add('pop');
        }
    }

    function reward(kind) {
        if (kind === 'chest') {
            play('chest');
            celebrate(0.55);
        } else {
            play('correct');
        }
    }

    /* The daily goal was just met: a short chime, a small paper burst
       and a bounce of the ring in the stats bar. When the goal streak
       pays a bonus, say so with a small float near the ring. */
    function goal(result) {
        const bonus = result && result.bonus ? Math.round(result.bonus) : 0;
        play('chest');
        celebrate(bonus ? 0.7 : 0.5);
        const pill = document.getElementById('dailyPill');
        if (pill && !REDUCED) {
            pill.classList.remove('just-met');
            void pill.offsetWidth;
            pill.classList.add('just-met');
            window.setTimeout(() => pill.classList.remove('just-met'), 2600);
        }
        if (bonus) {
            floatReward(pill, '+' + bonus + ' gems streak bonus');
        }
    }

    watchStats();

    window.Fun = {
        right,
        wrong,
        finish,
        reward,
        goal,
        celebrate,
        play
    };
})();
