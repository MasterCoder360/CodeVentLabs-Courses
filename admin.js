/* ============================================================
   CodeVent Labs — admin dashboard (admin.html)

   Owner-only. The page asks the Worker for /api/admin/overview with the
   signed-in session; the Worker has the final say and answers

     401  nobody is signed in
     403  signed in, but not an admin account
     200  the owner: accounts and totals

   Nothing here is a secret — the data only arrives over an authorised
   request, so the gate is the server's, not this file's.
   ============================================================ */

const loadingEl = document.getElementById('adminLoading');
const deniedEl = document.getElementById('adminDenied');
const panelEl = document.getElementById('adminPanel');
const errorEl = document.getElementById('adminError');

const deniedTitle = document.getElementById('deniedTitle');
const deniedText = document.getElementById('deniedText');
const deniedAction = document.getElementById('deniedAction');

const statsEl = document.getElementById('adminStats');
const rowsEl = document.getElementById('adminRows');
const emptyEl = document.getElementById('adminEmpty');
const countEl = document.getElementById('adminCount');
const subEl = document.getElementById('adminSub');
const footEl = document.getElementById('adminFoot');
const searchEl = document.getElementById('adminSearch');
const refreshBtn = document.getElementById('adminRefresh');

let everyone = [];
let joinedThisWeek = 0;
let busy = false;

function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
}

function formatDate(timestamp, withTime) {
    if (!timestamp) return '—';
    try {
        return new Date(timestamp).toLocaleDateString(undefined, {
            month: 'short', day: 'numeric', year: 'numeric',
            ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
        });
    } catch {
        return '—';
    }
}

function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
}

function hideError() {
    errorEl.hidden = true;
    errorEl.textContent = '';
}

function showDenied(kind) {
    loadingEl.hidden = true;
    panelEl.classList.add('hidden');
    deniedEl.classList.remove('hidden');

    if (kind === 'signed-out') {
        deniedTitle.textContent = 'Sign in first';
        deniedText.textContent = 'This page belongs to the site owner. Sign in with that account to see it.';
        deniedAction.textContent = 'SIGN IN';
        deniedAction.href = 'account.html';
    } else {
        deniedTitle.textContent = 'Admins only';
        deniedText.textContent = 'The account you are signed in with is not the site owner’s, so there is nothing to show here.';
        deniedAction.textContent = 'GO TO YOUR ACCOUNT';
        deniedAction.href = 'account.html';
    }
    hydrateIcons(deniedEl);
    window.scrollTo({ top: 0 });
}

/* ---------- Overview numbers ---------- */
const CARDS = [
    ['users', 'accounts', 'Accounts'],
    ['shield-check', 'verified', 'Email confirmed'],
    ['book', 'learners', 'Learners with progress'],
    ['check', 'lessons', 'Lessons finished'],
    ['package', 'paid', 'Paid learners'],
    ['zap', 'xp', 'Total XP'],
    ['heart', 'hearts', 'Hearts in play'],
    ['gem', 'gems', 'Gems held'],
    ['user-plus', 'newThisWeek', 'Joined this week'],
];

function renderStats(totals) {
    statsEl.innerHTML = '';
    CARDS.forEach(([icon, key, label]) => {
        const cell = el('div', 'account-stat');
        const iconWrap = el('span', 'account-stat-icon');
        iconWrap.appendChild(iconEl(icon));
        cell.appendChild(iconWrap);
        cell.appendChild(el('b', '', String(totals[key] || 0)));
        cell.appendChild(el('span', '', label));
        statsEl.appendChild(cell);
    });
}

/* ---------- Accounts table ---------- */
function renderRows() {
    const term = searchEl.value.trim().toLowerCase();
    const shown = term
        ? everyone.filter(user =>
            (user.name || '').toLowerCase().includes(term) ||
            (user.email || '').toLowerCase().includes(term))
        : everyone;

    rowsEl.innerHTML = '';
    shown.forEach(user => {
        const row = el('tr');

        const who = el('td');
        who.appendChild(el('span', 'admin-name', user.name || 'Learner'));
        who.appendChild(el('span', 'admin-email', user.email || ''));

        const joined = el('td', 'admin-date', formatDate(user.createdAt));
        const lessons = el('td', 'num', String(user.lessons || 0));
        const xp = el('td', 'num', String(user.xp || 0));
        const hearts = el('td', 'num', String(user.hearts === undefined ? 5 : user.hearts));
        const gems = el('td', 'num', String(user.gems || 0));

        const status = el('td');
        const chip = el('span', 'badge' + (user.emailVerified ? ' good' : ''));
        chip.appendChild(iconEl(user.emailVerified ? 'check' : 'mail'));
        chip.appendChild(el('span', '', user.emailVerified ? 'CONFIRMED' : 'UNCONFIRMED'));
        status.appendChild(chip);
        if (user.paid) {
            const paidChip = el('span', 'badge good admin-paid-chip');
            paidChip.appendChild(iconEl('check'));
            paidChip.appendChild(el('span', '', 'PAID'));
            status.appendChild(paidChip);
        }

        const actions = grantCell(user);

        [who, joined, lessons, xp, hearts, gems, status, actions]
            .forEach(cell => row.appendChild(cell));
        rowsEl.appendChild(row);
    });

    emptyEl.hidden = shown.length > 0;
    countEl.textContent = term
        ? `${shown.length} of ${everyone.length} account${everyone.length === 1 ? '' : 's'}`
        : `${everyone.length} account${everyone.length === 1 ? '' : 's'}`;
}

/* ---------- Give and take ----------
   Every button is a small delta the Worker applies and clamps. The row is
   rebuilt from the answer, so what the page shows is what got saved. */
function grantButton(user, label, title, changes) {
    const button = el('button', 'grant-btn', label);
    button.type = 'button';
    button.title = title;
    button.setAttribute('aria-label', title + ' for ' + (user.name || user.email));
    button.addEventListener('click', () => grant(user, changes));
    return button;
}

function grantGroup(title, buttons) {
    const wrap = el('div', 'grant-group');
    wrap.appendChild(el('span', 'grant-title', title));
    buttons.forEach(button => wrap.appendChild(button));
    return wrap;
}

function grantCell(user) {
    const cell = el('td', 'admin-grant');
    cell.appendChild(grantGroup('♥', [
        grantButton(user, '−', 'Take one heart', { hearts: -1 }),
        grantButton(user, '+', 'Give one heart', { hearts: 1 }),
        grantButton(user, 'FULL', 'Refill to five hearts', { refill: true }),
    ]));
    cell.appendChild(grantGroup('◆', [
        grantButton(user, '−10', 'Take 10 gems', { gems: -10 }),
        grantButton(user, '+10', 'Give 10 gems', { gems: 10 }),
    ]));
    cell.appendChild(grantGroup('XP', [
        grantButton(user, '−50', 'Take 50 XP', { xp: -50 }),
        grantButton(user, '+50', 'Give 50 XP', { xp: 50 }),
    ]));
    /* Paid access: the one switch that opens the units behind the Buy
       button on the course map. */
    cell.appendChild(grantGroup('PAY', user.paid
        ? [grantButton(user, 'REVOKE', 'Take paid access away', { paid: false })]
        : [grantButton(user, 'PAID', 'Mark as paid and unlock the paid units', { paid: true })]));
    return cell;
}

/* Totals after an adjustment, so the cards never disagree with the rows. */
function recomputeTotals() {
    const totals = {
        accounts: everyone.length, verified: 0, learners: 0, paid: 0, lessons: 0,
        xp: 0, gems: 0, hearts: 0, newThisWeek: joinedThisWeek,
    };
    everyone.forEach(user => {
        if (user.emailVerified) totals.verified += 1;
        if (user.lessons) totals.learners += 1;
        if (user.paid) totals.paid += 1;
        totals.lessons += Number(user.lessons) || 0;
        totals.xp += Number(user.xp) || 0;
        totals.gems += Number(user.gems) || 0;
        totals.hearts += user.hearts === undefined ? 5 : Number(user.hearts) || 0;
    });
    return totals;
}

async function grant(user, changes) {
    if (busy) return;
    busy = true;
    hideError();
    rowsEl.querySelectorAll('.grant-btn').forEach(button => { button.disabled = true; });
    try {
        const data = await CLOUD.adminGrant(user.id, changes);
        const saved = data.user || {};
        user.hearts = saved.hearts;
        user.gems = saved.gems;
        user.xp = saved.xp;
        if (changes.paid !== undefined) {
            user.paid = saved.paid === true;
            user.paidAt = saved.paidAt || 0;
        }
        renderStats(recomputeTotals());
        renderRows();
    } catch (err) {
        showError(err.message || 'Could not update that account.');
        hydrateIcons(document);
    } finally {
        busy = false;
        rowsEl.querySelectorAll('.grant-btn').forEach(button => { button.disabled = false; });
    }
}

/* ---------- Load ---------- */
function showPanel(data) {
    hideError();
    everyone = Array.isArray(data.users) ? data.users : [];
    joinedThisWeek = Number((data.totals || {}).newThisWeek) || 0;

    loadingEl.hidden = true;
    deniedEl.classList.add('hidden');
    panelEl.classList.remove('hidden');

    renderStats(data.totals || {});
    renderRows();

    subEl.textContent = 'Signed in as ' + data.admin
        + ' · updated ' + formatDate(data.generatedAt || Date.now(), true);
    footEl.textContent = 'Passwords and sessions are never part of this page; '
        + 'accounts with no progress simply show 0 lessons.';

    hydrateIcons(panelEl);
    window.scrollTo({ top: 0 });
}

async function load() {
    hideError();
    refreshBtn.disabled = true;
    loadingEl.hidden = false;

    if (!CLOUD.hasToken()) {
        CLOUD.forget();
        showDenied('signed-out');
        refreshBtn.disabled = false;
        return;
    }

    try {
        const data = await CLOUD.adminOverview();
        showPanel(data);
    } catch (err) {
        if (err.status === 401) {
            CLOUD.forget();
            showDenied('signed-out');
        } else if (err.status === 403) {
            showDenied('not-admin');
        } else {
            loadingEl.hidden = true;
            panelEl.classList.add('hidden');
            deniedEl.classList.add('hidden');
            showError(err.message || 'Could not load the dashboard. Try again in a moment.');
        }
    } finally {
        refreshBtn.disabled = false;
        hydrateIcons(document);
    }
}

refreshBtn.addEventListener('click', load);
searchEl.addEventListener('input', renderRows);

hydrateIcons();
load();
