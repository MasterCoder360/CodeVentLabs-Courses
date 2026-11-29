/* ============================================================
   INSTALL PAGE — behaviour

   Drives the hero button and the inline step panel from
   window.CVL_PWA (see pwa.js):

   - Android / Chrome / Edge  → the button fires the real install
     prompt, so one tap installs it. If the browser has not handed
     us a prompt, the same button opens the manual steps instead.
   - iPhone & iPad            → Safari cannot be prompted from JS,
     so the button says SHOW ME HOW and opens the Share → Add to
     Home Screen steps right under the button.
   - Desktop                  → same as Android, minus the prompt
     on browsers that do not offer one.

   Nothing scrolls the page. The steps open in place.
   ============================================================ */

(() => {
    'use strict';

    const status = document.getElementById('installStatus');
    const cta = document.getElementById('installCta');
    const hint = document.getElementById('installHint');
    const offlineLine = document.getElementById('offlineStatus');
    const offlineText = document.getElementById('offlineText');
    const panel = document.getElementById('installHowto');
    const panelIcon = document.getElementById('howtoIcon');
    const panelTitle = document.getElementById('howtoTitle');
    const panelSteps = document.getElementById('howtoSteps');
    const panelNote = document.getElementById('howtoNote');

    /* icons.js only defines hydrateIcons(); every other page has
       script.js call it. This page has no game code, so it does it here. */
    if (typeof hydrateIcons === 'function') hydrateIcons();

    if (!status || !cta) return;

    const HOWTO = {
        ios: {
            icon: 'hand',
            title: 'Add to Home Screen',
            steps: [
                'Open this page in <strong>Safari</strong> — Chrome and Firefox on iOS cannot install.',
                'Tap the <strong>Share</strong> button: the square with an arrow pointing up.',
                'Scroll the menu and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.'
            ],
            note: 'In another app’s browser? Tap Share, then <strong>Open in Safari</strong> first.'
        },
        android: {
            icon: 'globe',
            title: 'Install from the Chrome menu',
            steps: [
                'Open this page in <strong>Chrome</strong> or <strong>Samsung Internet</strong>.',
                'Tap the <strong>⋮</strong> menu in the top-right corner.',
                'Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>) and confirm.'
            ],
            note: 'In an app like Instagram or Gmail? Tap its menu and choose <strong>Open in Chrome</strong> first.'
        },
        desktop: {
            icon: 'package',
            title: 'Install from the address bar',
            steps: [
                'In <strong>Chrome</strong> or <strong>Edge</strong>, click the install icon at the right end of the address bar.',
                'No icon? Open the <strong>⋮</strong> menu, then <strong>Cast, save and share → Install page as app</strong>.',
                'Click <strong>Install</strong>. It opens in its own window from then on.'
            ],
            note: 'Firefox and Safari on desktop do not install web apps — everything still works in the tab.'
        }
    };

    let current = null;

    function setStatus(text, cls) {
        status.textContent = text;
        status.classList.remove('is-ready', 'is-installed');
        if (cls) status.classList.add(cls);
    }

    function platformKey(platform) {
        return platform.iOS ? 'ios' : platform.android ? 'android' : 'desktop';
    }

    function hideHowto() {
        if (!panel) return;
        panel.hidden = true;
        if (cta.dataset.mode === 'show') setMode('show');
        else cta.setAttribute('aria-expanded', 'false');
    }

    function showHowto(key) {
        const content = HOWTO[key] || HOWTO.desktop;
        if (!panel || !panelSteps) return;

        /* hydrateIcons() skips any node it has already filled, so the
           icon slot is rebuilt from iconEl() each time the device changes. */
        if (panelIcon && typeof iconEl === 'function') {
            panelIcon.innerHTML = '';
            panelIcon.appendChild(iconEl(content.icon));
        }
        if (panelTitle) panelTitle.textContent = content.title;
        panelSteps.innerHTML = content.steps.map((step) => `<li>${step}</li>`).join('');
        if (panelNote) panelNote.innerHTML = content.note;

        panel.hidden = false;
        if (cta.dataset.mode === 'show') setMode('show');
        else cta.setAttribute('aria-expanded', 'true');
    }

    function setMode(mode) {
        cta.dataset.mode = mode;
        if (mode === 'show') {
            /* Keep the label honest across later state emits: an open panel
               must not be relabelled SHOW ME HOW by a refresh. */
            const open = !!(panel && !panel.hidden);
            cta.textContent = open ? 'HIDE STEPS' : 'SHOW ME HOW';
            cta.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
    }

    function render(state) {
        current = platformKey(state.platform);

        if (state.installed) {
            setStatus('Already installed — you are running the app.', 'is-installed');
            cta.hidden = true;
            hideHowto();
            hint.textContent = 'Open it from your home screen or dock, any time.';
            return;
        }

        cta.hidden = false;
        cta.disabled = false;

        if (state.canPrompt) {
            setStatus('Your browser can install it right now.', 'is-ready');
            cta.textContent = 'INSTALL APP';
            setMode('prompt');
            hint.textContent = 'One tap. No store, no download.';
        } else if (current === 'ios') {
            setStatus('On iPhone and iPad, install from Safari’s Share menu.');
            setMode('show');
            hint.textContent = 'Three taps — I will show you exactly where.';
        } else if (current === 'android') {
            setStatus('Your browser installs this from its own menu.');
            setMode('show');
            hint.textContent = 'Three taps — I will show you exactly where.';
        } else {
            setStatus('Your browser installs this from its own menu.');
            setMode('show');
            hint.textContent = 'Three taps — I will show you exactly where.';
        }

        if (offlineLine) {
            offlineLine.hidden = !state.offlineReady;
            if (state.offlineReady && offlineText) {
                offlineText.textContent = 'Offline copy ready — installed or not.';
            }
        }
    }

    cta.addEventListener('click', async () => {
        if (cta.dataset.mode !== 'prompt') {
            /* Toggle in place: no scrollIntoView, no jump to another section. */
            if (panel && panel.hidden) showHowto(current);
            else hideHowto();
            return;
        }

        cta.disabled = true;
        const outcome = await window.CVL_PWA.promptInstall();
        cta.disabled = false;

        if (outcome === 'accepted') {
            setStatus('Installed — look for the CodeVent icon.', 'is-installed');
            cta.hidden = true;
            hideHowto();
            hint.textContent = 'It is on your home screen or dock now.';
        } else if (outcome === 'dismissed') {
            setStatus('No problem — tap below whenever you want the steps.');
            setMode('show');
            showHowto(current);
        } else {
            /* The browser withheld its prompt (an in-app browser, or a
               previous dismissal). Manual route still works. */
            setStatus('This browser installs from its own menu.');
            setMode('show');
            showHowto(current);
        }
    });

    if (window.CVL_PWA) {
        window.CVL_PWA.onChange(render);
    } else {
        current = 'desktop';
        setStatus('This browser cannot install the app.');
        setMode('show');
    }
})();
