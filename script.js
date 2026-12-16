/* ============================================================
   CodeVent Labs — Courses page logic (courses.labs.cosmospark.org)
   Duolingo-style path, XP / gems / hearts / streak.

   Progress is kept in localStorage under the key below and, when
   someone is signed in, the same object is synced to their cloud
   account through CLOUD (see cloud.js and cloud/worker.js). The
   client only ever holds a session token — no database secrets.
   ============================================================ */

const STORAGE_KEY = 'cvl_courses_v1';

/* ---------- Course catalog ---------- */
const COURSES = [
    { id: 'python',  name: 'Python',        icon: 'python',              available: true  },
    { id: 'webdev',  name: 'Web Dev',       icon: 'globe',               available: false },
    { id: 'robotics',name: 'Robotics',      icon: 'bot',                 available: false },
    { id: 'scratch', name: 'Scratch',       icon: 'cat',                 available: false },
    { id: 'ai',      name: 'AI Basics',     icon: 'brain',               available: false },
];

/* ---------- Payment link ----------
   Paste the payment link from Gumroad here. It works for buyers in the US
   and everywhere else — card, PayPal, and UPI in India — and the seller
   account is free to open (no monthly fee, no credit card needed). Until
   the link starts with http:// or https:// the Buy buttons explain that
   payments are not switched on yet, so nothing points at a dead page.
   The price is only used for the button labels; the real amount, in USD,
   is the one set on the payment link itself. */
const PAYMENT = {
    link: '',                 // e.g. 'https://codeventlabs.gumroad.com/l/python-units-3-4'
    price: '$6',
    methods: 'Card, PayPal, or UPI in India — charged in USD',
};

function paymentReady() {
    return /^https?:\/\//i.test(PAYMENT.link);
}

/* ---------- Default account state (guest) ---------- */
const DEFAULT_STATE = {
    user: null,            // { id, name, email } once signed in
    course: 'python',
    xp: 0,
    gems: 500,
    hearts: 5,
    heartsAt: 0,           // when the countdown to the next heart started (0 = full)
    premium: false,        // the owner's account never runs out of hearts
    edu: false,            // EDU mode (student or teacher): no heart limit, all units free
    paid: false,           // owner-granted access to the units after Unit 2
    paidAt: 0,
    unlocked: [],          // lessons a teacher opened early for this student
    scores: {},            // { lessonId: { acc, at } } — best accuracy, for the teacher
    streak: 0,
    lastActive: null,      // ISO date string of last completed lesson
    completed: {},         // { courseId: [lessonId, ...] }
    daily: { date: '', xp: 0, done: false, streak: 0 },  // today's daily goal and goal streak, synced with the account
};

function loadState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return structuredClone(DEFAULT_STATE);
        return Object.assign(structuredClone(DEFAULT_STATE), JSON.parse(raw));
    } catch {
        return structuredClone(DEFAULT_STATE);
    }
}

function persistStateLocally() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
        console.warn('Could not persist progress locally:', e);
    }
}

function saveState() {
    persistStateLocally();
    if (!applyingRemote) queueCloudSave();
}

let state = loadState();

/* ---------- Daily goal ----------
   A small target for the day: 30 XP fills the ring in the stats bar,
   and +10 gems is the reward for reaching it. Reach it on several days
   in a row and every third day adds a bonus of +25 gems. The record
   lives in the progress object (state.daily), so it travels with the
   signed-in account and is saved on this device for guests. A new day
   starts a fresh ring and keeps the streak while the run goes on. */
const DAILY_KEY = 'cvl_daily_goal_v1';   // old device-only copy, moved into state
const DAILY_GOAL = 30;
const DAILY_REWARD = 10;
const DAILY_STREAK_EVERY = 3;            // every third day in a row pays a bonus
const DAILY_STREAK_BONUS = 25;

function dateKey(d) {
    return d.getFullYear() + '-'
        + String(d.getMonth() + 1).padStart(2, '0') + '-'
        + String(d.getDate()).padStart(2, '0');
}

function todayKey() {
    return dateKey(new Date());
}

function yesterdayKey() {
    const now = new Date();
    return dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
}

/* Read a saved daily record as-is (any date), or null when it is junk. */
function readDaily(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) return null;
    const xp = Math.max(0, Math.floor(Number(raw.xp) || 0));
    const streak = Math.min(10000, Math.max(0, Math.floor(Number(raw.streak) || 0)));
    return { date: raw.date, xp, done: raw.done === true || xp >= DAILY_GOAL, streak };
}

/* Copy today's record from the old device-only key, if there is one. */
function adoptLegacyDaily() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(DAILY_KEY) || 'null'); } catch { saved = null; }
    try { localStorage.removeItem(DAILY_KEY); } catch { /* ignore */ }
    const legacy = readDaily(saved);
    if (!legacy) return;
    const current = readDaily(state.daily);
    if (!current || legacy.date > current.date
        || (legacy.date === current.date && legacy.xp > current.xp)) {
        state.daily = legacy;
        persistStateLocally();
    }
}

/* Start a fresh ring when the date changes (for example when the tab
   stays open past midnight). The goal streak carries over only when
   yesterday's goal was met. */
function resetDailyIfNeeded() {
    const today = todayKey();
    const saved = readDaily(state.daily);
    if (saved && saved.date === today) {
        state.daily = saved;
        return false;
    }
    const carry = (saved && saved.done && saved.date === yesterdayKey()) ? saved.streak : 0;
    state.daily = { date: today, xp: 0, done: false, streak: carry };
    persistStateLocally();
    return true;
}

const DAILY_RING_LEN = 2 * Math.PI * 15;

function renderDaily() {
    resetDailyIfNeeded();
    const fill = document.getElementById('dailyRingFill');
    const count = document.getElementById('dailyCount');
    const pill = document.getElementById('dailyPill');
    if (!fill || !count || !pill) return;
    const d = readDaily(state.daily) || { date: todayKey(), xp: 0, done: false, streak: 0 };
    const shown = Math.min(d.xp, DAILY_GOAL);
    fill.style.strokeDashoffset = (DAILY_RING_LEN * (1 - shown / DAILY_GOAL)).toFixed(2);
    count.textContent = d.done ? 'done!' : shown + '/' + DAILY_GOAL;
    pill.classList.toggle('done', d.done);
    pill.title = d.done
        ? 'Daily goal met — +' + DAILY_REWARD + ' gems. Come back tomorrow!'
        : shown + ' of ' + DAILY_GOAL + ' XP today · +' + DAILY_REWARD + ' gems at the goal';
    const streakEl = document.getElementById('dailyStreak');
    if (streakEl) {
        streakEl.hidden = !(d.streak > 0);
        if (d.streak > 0) {
            streakEl.textContent = '\uD83D\uDD25 ' + d.streak;
            const toBonus = DAILY_STREAK_EVERY - (d.streak % DAILY_STREAK_EVERY);
            streakEl.title = d.streak + (d.streak === 1 ? ' day' : ' days') + ' in a row with the goal'
                + (d.done && toBonus === DAILY_STREAK_EVERY
                    ? ' · next bonus in ' + DAILY_STREAK_EVERY + ' days'
                    : ' · +' + DAILY_STREAK_BONUS + ' gems bonus every ' + DAILY_STREAK_EVERY + ' days in a row');
        }
    }
}

/* Add XP to today's ring. Returns null until the goal is met; on the
   step that meets it, returns { streak, bonus } so the caller can
   celebrate and save the gem reward. */
function addDailyXP(amount) {
    resetDailyIfNeeded();
    const d = state.daily;
    if (d.done) return null;
    d.xp += amount;
    if (d.xp >= DAILY_GOAL) {
        d.done = true;
        d.streak = (d.streak || 0) + 1;
        state.gems += DAILY_REWARD;
        let bonus = 0;
        if (d.streak % DAILY_STREAK_EVERY === 0) {
            bonus = DAILY_STREAK_BONUS;
            state.gems += bonus;
        }
        return { streak: d.streak, bonus };
    }
    return null;
}

/* ---------- Hearts ----------
   Hearts come back on their own: one every HEART_REFILL_MS until the
   bar is full again, so nobody is ever stuck at zero. heartsAt is the
   moment the countdown for the next heart started; 0 means full. The
   owner's account is premium and simply never loses a heart. */
const MAX_HEARTS = 5;
const HEART_REFILL_MS = 30 * 60 * 1000;

/* The owner's account and every EDU account (teacher or student) never
   lose a heart. */
function freeHearts() {
    return state.premium === true || state.edu === true;
}

function normalizeHearts() {
    if (freeHearts()) {
        state.hearts = MAX_HEARTS;
        state.heartsAt = 0;
        return;
    }
    if (state.hearts >= MAX_HEARTS) {
        state.hearts = MAX_HEARTS;
        state.heartsAt = 0;
    } else if (!state.heartsAt) {
        state.heartsAt = Date.now();
    }
}

/* Add every heart that has finished its countdown. Returns true when the
   bar changed, so callers know to save and redraw. */
function refillHearts(now) {
    if (freeHearts()) {
        if (state.hearts === MAX_HEARTS) return false;
        state.hearts = MAX_HEARTS;
        state.heartsAt = 0;
        return true;
    }
    if (state.hearts >= MAX_HEARTS) {
        if (state.heartsAt) { state.heartsAt = 0; return true; }
        return false;
    }
    const at = now || Date.now();
    if (!state.heartsAt) { state.heartsAt = at; return true; }
    let gained = 0;
    while (state.hearts < MAX_HEARTS && at - state.heartsAt >= HEART_REFILL_MS) {
        state.hearts += 1;
        state.heartsAt += HEART_REFILL_MS;
        gained += 1;
    }
    if (state.hearts >= MAX_HEARTS) state.heartsAt = 0;
    return gained > 0;
}

function spendHeart() {
    if (freeHearts()) return;
    if (state.hearts >= MAX_HEARTS) state.heartsAt = Date.now();
    state.hearts = Math.max(0, state.hearts - 1);
}

function heartRefillLabel() {
    if (freeHearts()) return 'unlimited';
    if (state.hearts >= MAX_HEARTS) return 'hearts';
    const started = state.heartsAt || Date.now();
    const left = Math.max(0, HEART_REFILL_MS - (Date.now() - started));
    const minutes = Math.floor(left / 60000);
    const seconds = Math.floor((left % 60000) / 1000);
    return 'next ' + minutes + ':' + String(seconds).padStart(2, '0');
}

/* ---------- Cloud sync ----------
   localStorage stays the working copy the page reads; while a session
   token exists the same progress object is pushed to the account. */
const CLOUD_SAVE_DELAY = 800;
let applyingRemote = false;
let cloudTimer = null;

function progressOf(source) {
    const copy = Object.assign({}, source);
    delete copy.user;
    return copy;
}

function cloudReady() {
    return typeof CLOUD !== 'undefined' && CLOUD.hasToken();
}

function queueCloudSave() {
    if (!cloudReady()) return;
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(pushCloudState, CLOUD_SAVE_DELAY);
}

async function pushCloudState() {
    clearTimeout(cloudTimer);
    if (!cloudReady()) return;
    try {
        await CLOUD.saveProgress(progressOf(state));
    } catch (err) {
        if (err.status === 401) signOutLocally();
    }
}

function signOutLocally() {
    if (typeof CLOUD !== 'undefined') CLOUD.forget();
    state.user = null;
    state.premium = false;
    state.edu = false;
    state.paid = false;
    state.paidAt = 0;
    normalizeHearts();
    applyingRemote = true;
    saveState();
    applyingRemote = false;
    renderStats();
}

/* Pull the account's progress once on load and merge whatever was
   earned on this device (union of lessons, best of the counters). */
async function restoreCloudAccount() {
    if (!cloudReady()) return;
    renderStats();
    try {
        const data = await CLOUD.me();
        const merged = CLOUD.mergeProgress(progressOf(state), data.state);
        applyingRemote = true;
        state = Object.assign(loadState(), merged, {
            user: data.user,
            premium: !!data.admin,
            edu: data.edu === true,
        });
        normalizeHearts();
        refillHearts();
        saveState();
        applyingRemote = false;
        renderStats();
        renderPath();
        await CLOUD.saveProgress(progressOf(state));
        await checkInbox();
    } catch (err) {
        if (err.status === 401) signOutLocally();
    }
}

/* ---------- Messages from the site owner ----------
   A signed-in account checks its inbox when the page loads (and when the
   tab comes back). An unread message opens in a large pop-up at once;
   REPLY opens a text box that sends the answer back. The owner sees
   replies on admin.html and in this same pop-up on their own account.
   Only the server holds the thread; nothing is kept on this device. */
const messageModal = document.getElementById('messageModal');
const messageTitle = document.getElementById('messageModalTitle');
const messageFrom = document.getElementById('messageFrom');
const messageBody = document.getElementById('messageBody');
const messageReplyForm = document.getElementById('messageReplyForm');
const messageReplyText = document.getElementById('messageReplyText');
const messageReplyError = document.getElementById('messageReplyError');
const messageReplyBtn = document.getElementById('messageReplyBtn');
const messageReplyCancel = document.getElementById('messageReplyCancel');
const messageReplySend = document.getElementById('messageReplySend');
const messageReplyDone = document.getElementById('messageReplyDone');
const messageModalClose = document.getElementById('messageModalClose');
const messageModalDone = document.getElementById('messageModalDone');

let messageQueue = [];
let currentMessage = null;
let messageSending = false;
let inboxChecking = false;

function formatMessageTime(timestamp) {
    if (!timestamp) return '';
    try {
        return new Date(timestamp).toLocaleString(undefined, {
            month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
        });
    } catch {
        return '';
    }
}

function resetMessageForm() {
    messageReplyForm.hidden = true;
    messageReplyDone.hidden = true;
    messageReplyDone.textContent = '';
    messageReplyBtn.hidden = false;
    messageReplyBtn.disabled = false;
    messageReplyText.value = '';
    messageReplyError.hidden = true;
    messageReplyError.textContent = '';
    messageReplySend.disabled = false;
}

function closeMessageModal() {
    if (!messageModal) return;
    messageModal.classList.add('hidden');
    messageQueue = [];
    currentMessage = null;
}

function showMessage(message) {
    if (!message || !messageModal) return;
    currentMessage = message;
    const fromUser = message.sender === 'user';
    const name = message.userName || 'Learner';
    messageTitle.textContent = fromUser
        ? 'Reply from ' + name
        : 'A message from CodeVent Labs';
    const when = formatMessageTime(message.createdAt);
    messageFrom.textContent = fromUser
        ? [name + (message.userEmail ? ' · ' + message.userEmail : ''), when].filter(Boolean).join(' · ')
        : ['CodeVent Labs team', when].filter(Boolean).join(' · ');
    messageBody.textContent = message.body;
    resetMessageForm();
    messageModal.classList.remove('hidden');
    /* Shown to the reader: it will not pop up again on the next visit. */
    CLOUD.markMessagesRead([message.id]).catch(() => {});
}

async function checkInbox() {
    if (!messageModal || !cloudReady() || inboxChecking) return;
    inboxChecking = true;
    try {
        const data = await CLOUD.messages();
        const list = Array.isArray(data.messages) ? data.messages : [];
        const known = new Set(messageQueue.map(m => m.id));
        if (currentMessage) known.add(currentMessage.id);
        list.forEach(message => {
            if (message && message.id && !known.has(message.id)) {
                messageQueue.push(message);
                known.add(message.id);
            }
        });
        if (!currentMessage && messageQueue.length && messageModal.classList.contains('hidden')) {
            showMessage(messageQueue.shift());
        }
    } catch {
        /* offline or signed out: the next visit tries again */
    } finally {
        inboxChecking = false;
    }
}

if (messageModal) {
    messageReplyBtn.addEventListener('click', () => {
        if (!currentMessage) return;
        messageReplyForm.hidden = false;
        messageReplyBtn.hidden = true;
        messageReplyError.hidden = true;
        messageReplyText.focus();
    });
    messageReplyCancel.addEventListener('click', resetMessageForm);
    messageReplyForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (!currentMessage || messageSending) return;
        const text = messageReplyText.value.trim();
        if (!text) {
            messageReplyError.textContent = 'Write a reply first.';
            messageReplyError.hidden = false;
            messageReplyText.focus();
            return;
        }
        messageSending = true;
        messageReplySend.disabled = true;
        messageReplyError.hidden = true;
        try {
            await CLOUD.replyMessage(text,
                currentMessage.sender === 'user' ? currentMessage.userId : null);
            messageReplyForm.hidden = true;
            messageReplyDone.textContent = 'Reply sent.';
            messageReplyDone.hidden = false;
        } catch (err) {
            messageReplyError.textContent = err.message || 'Could not send that reply. Try again.';
            messageReplyError.hidden = false;
            messageReplySend.disabled = false;
        } finally {
            messageSending = false;
        }
    });
    messageModalClose.addEventListener('click', closeMessageModal);
    messageModalDone.addEventListener('click', closeMessageModal);
    messageModal.addEventListener('click', event => {
        if (event.target === messageModal) closeMessageModal();
    });
}

/* A purchase is confirmed by the owner, not by this page, so re-read the
   account when the tab comes back: the paid flag lands without a reload. */
let lastAccountSync = Date.now();
document.addEventListener('visibilitychange', () => {
    if (document.hidden || run || !cloudReady()) return;
    if (Date.now() - lastAccountSync < 60000) return;
    lastAccountSync = Date.now();
    restoreCloudAccount();
});

/* ---------- Navbar scroll behavior (same as labs.cosmospark.org) ---------- */
const navbar = document.getElementById('navbar');
window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 50);
});

/* ---------- Stats bar rendering ---------- */
function renderStats() {
    document.getElementById('statStreak').textContent = state.streak;
    document.getElementById('statXP').textContent = state.xp;
    document.getElementById('statGems').textContent = state.gems;
    document.getElementById('statHearts').textContent = freeHearts() ? '∞' : state.hearts;
    const heartLabel = document.getElementById('statHeartLabel');
    if (heartLabel) heartLabel.textContent = heartRefillLabel();
    const heartPill = document.getElementById('statHearts').closest('.stat-pill');
    if (heartPill) {
        heartPill.title = freeHearts()
            ? (state.edu ? 'EDU class: unlimited hearts' : 'Premium account: unlimited hearts')
            : state.hearts >= MAX_HEARTS ? 'Hearts full'
            : 'One heart every 30 minutes — next in ' + heartRefillLabel().replace('next ', '');
    }
    const signedIn = !!(state.user && state.user.name);
    document.getElementById('accountName').textContent = signedIn ? state.user.name : 'Guest';
    setAvatar(signedIn ? 'user' : 'bird');
    renderDaily();
}

function setAvatar(name) {
    const holder = document.getElementById('avatarIcon');
    if (!holder || holder.dataset.avatar === name) return;
    holder.dataset.avatar = name;
    holder.innerHTML = '';
    holder.appendChild(iconEl(name));
}

/* ---------- Streak bookkeeping ---------- */
function touchStreak() {
    const today = new Date().toDateString();
    if (state.lastActive === today) return;
    const yesterday = new Date(Date.now() - 864e5).toDateString();
    state.streak = (state.lastActive === yesterday) ? state.streak + 1 : 1;
    state.lastActive = today;
}

/* ---------- Course selector (flag row) ---------- */
function renderCourseSelector() {
    const wrap = document.querySelector('.course-selector-inner');
    wrap.innerHTML = '';
    COURSES.forEach(c => {
        const btn = document.createElement('button');
        btn.className = 'course-flag'
            + (c.id === state.course ? ' active' : '')
            + (c.available ? ' available' : ' coming-soon');
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(c.id === state.course));
        btn.title = c.available ? c.name : `${c.name} — coming soon`;
        const flagIcon = el('span', 'flag-icon');
        flagIcon.appendChild(iconEl(c.icon));
        btn.appendChild(flagIcon);
        btn.appendChild(el('span', 'flag-name', c.name));
        btn.addEventListener('click', () => {
            if (!c.available) return;           // locked courses do nothing yet
            state.course = c.id;
            saveState();
            renderCourseSelector();
        });
        wrap.appendChild(btn);
    });
}

/* ---------- Path helpers ---------- */
const pathEl = document.getElementById('path');
const nodes = Array.from(pathEl.querySelectorAll('.node'));
const lessonNodes = nodes.filter(n => !n.classList.contains('node-chest')
                                   && !n.classList.contains('node-trophy'));

function completedSet() {
    return new Set((state.completed[state.course] || []));
}

function renderPath() {
    const done = completedSet();
    const paidOpen = hasPaidAccess();
    // A teacher can open single lessons ahead of the order (EDU mode).
    const early = new Set(Array.isArray(state.unlocked) ? state.unlocked : []);
    // Nodes unlock strictly in map order: the first unfinished node is "current".
    // The paid half is skipped until the owner marks the account as paid.
    const currentNode = nodes.find(n => !done.has(n.dataset.lesson)
                                       && !(n.dataset.paid && !paidOpen)
                                       && !early.has(n.dataset.lesson));

    nodes.forEach(node => {
        const id = node.dataset.lesson;
        node.classList.remove('completed', 'current', 'locked', 'unlocked');
        if (done.has(id)) node.classList.add('completed');
        else if (node.dataset.paid && !paidOpen) node.classList.add('locked');
        else if (node === currentNode) node.classList.add('current');
        else if (early.has(id)) node.classList.add('unlocked');
        else node.classList.add('locked');
    });

    renderPaywall();

    // Progress bar = completed nodes / total nodes
    const pct = Math.round((done.size / nodes.length) * 100);
    document.getElementById('pathProgressFill').style.width = pct + '%';
    document.getElementById('pathProgressText').textContent = pct + '%';
}

/* ---------- Modals ---------- */
const lessonModal = document.getElementById('lessonModal');
const authModal = document.getElementById('authModal');

function openModal(m) { m.classList.remove('hidden'); }
function closeModal(m) { m.classList.add('hidden'); }

document.getElementById('lessonModalClose').onclick = () => closeModal(lessonModal);
document.getElementById('lessonModalCancel').onclick = () => closeModal(lessonModal);
document.getElementById('authModalClose').onclick = () => closeModal(authModal);
document.getElementById('authModalLater').onclick = () => closeModal(authModal);
[lessonModal, authModal].forEach(m =>
    m.addEventListener('click', e => { if (e.target === m) closeModal(m); }));

/* ---------- Buy gate (everything after Unit 2) ----------
   The nodes past the paywall carry data-paid="1". Access is granted by
   the owner in admin.html, stored on the server and only then merged into
   this page — clearing the flag here unlocks nothing. */
const paywallEl = document.getElementById('paywall');
const paywallModal = document.getElementById('paywallModal');
const paywallBuy = document.getElementById('paywallBuy');
const paywallModalBuy = document.getElementById('paywallModalBuy');

function hasPaidAccess() {
    return state.paid === true || state.premium === true || state.edu === true;
}

function renderPaywall() {
    if (!paywallEl) return;
    const open = hasPaidAccess();
    paywallEl.classList.toggle('unlocked', open);

    const icon = document.getElementById('paywallIcon');
    if (icon && icon.dataset.icon !== (open ? 'unlocked' : 'locked')) {
        icon.dataset.icon = open ? 'unlocked' : 'locked';
        icon.innerHTML = '';
        icon.appendChild(iconEl(open ? 'check' : 'lock'));
    }

    document.getElementById('paywallTitle').textContent = open
        ? 'Units 3 and up are unlocked'
        : 'Unlock Unit 3 onwards';
    document.getElementById('paywallText').textContent = open
        ? 'Paid access is on this account, so the rest of the course is yours.'
        : 'Units 1 and 2 are free forever. Buy the rest of the course once and keep it on your account.';
    document.getElementById('paywallNote').hidden = open;
    paywallBuy.hidden = open;
    paywallBuy.textContent = 'BUY · ' + PAYMENT.price;
    paywallModalBuy.textContent = 'BUY · ' + PAYMENT.price;
}

function openPaywall() {
    const body = document.getElementById('paywallModalBody');
    if (!paymentReady()) {
        body.textContent = 'Payments are not switched on yet, so there is nothing to pay here. '
            + 'Ask the owner for the payment link; once your account is marked as paid, '
            + 'units 3 and up open on this map.';
        paywallModalBuy.hidden = true;
    } else {
        body.textContent = 'Units 1 and 2 stay free. One payment of ' + PAYMENT.price
            + ' opens the rest of the course on your account — ' + PAYMENT.methods
            + ', and the units unlock once the owner confirms it.'
            + (state.user ? '' : ' Sign in first so the payment can be linked to your account.');
        paywallModalBuy.hidden = false;
        paywallModalBuy.href = PAYMENT.link;
    }
    openModal(paywallModal);
}

paywallBuy.addEventListener('click', () => {
    if (paymentReady()) {
        window.open(PAYMENT.link, '_blank', 'noopener');
        return;
    }
    openPaywall();
});
document.getElementById('paywallModalClose').onclick = () => closeModal(paywallModal);
document.getElementById('paywallModalCancel').onclick = () => closeModal(paywallModal);
paywallModal.addEventListener('click', e => { if (e.target === paywallModal) closeModal(paywallModal); });

let pendingLesson = null;

function onNodeClick(node) {
    const id = node.dataset.lesson;

    if (node.classList.contains('locked')) {
        if (node.dataset.paid && !hasPaidAccess()) {
            openPaywall();
            return;
        }
        setModalTitle('lock', 'Locked');
        document.getElementById('lessonModalBody').textContent =
            'Finish the previous lesson to unlock this one.';
        document.getElementById('lessonModalStart').style.display = 'none';
        pendingLesson = null;
        openModal(lessonModal);
        return;
    }

    const isChest = node.classList.contains('node-chest');
    const isTrophy = node.classList.contains('node-trophy');
    const isPractice = node.classList.contains('node-practice');
    const lesson = LESSONS[id];
    const comingSoon = !isChest && !isTrophy && !isPractice && !lesson;

    setModalTitle(
        isChest ? 'gift' : lesson ? lesson.icon : isTrophy ? 'trophy' : 'book',
        isChest ? 'Reward Chest' : lesson ? lesson.title
        : isTrophy ? 'Unit Review' : 'Lesson');
    document.getElementById('lessonModalBody').textContent =
        isChest ? 'Open this chest to collect +20 gems.'
        : lesson ? lesson.blurb
        : comingSoon ? 'This lesson is still being written. Check back soon!'
        : 'Complete this to earn XP and keep your streak alive!';
    const startBtn = document.getElementById('lessonModalStart');
    startBtn.style.display = comingSoon ? 'none' : '';
    startBtn.textContent = isChest ? 'OPEN' : 'START';
    pendingLesson = { node, id, isChest };
    openModal(lessonModal);
}

document.getElementById('lessonModalStart').addEventListener('click', () => {
    if (!pendingLesson) return;
    const { node, id, isChest } = pendingLesson;

    if (state.hearts <= 0 && !isChest) {
        document.getElementById('lessonModalBody').textContent =
            'You are out of hearts! One comes back every 30 minutes, or refill all five now for 350 gems.';
        document.getElementById('lessonModalStart').textContent = 'REFILL · 350 gems';
        if (state.gems >= 350) {
            state.gems -= 350;
            state.hearts = MAX_HEARTS;
            state.heartsAt = 0;
            saveState();
            renderStats();
            document.getElementById('lessonModalStart').textContent = 'START';
        }
        return;
    }

    // Real lessons open the full-screen lesson player
    if (LESSONS[id]) {
        pendingLesson = null;
        closeModal(lessonModal);
        startLesson(id);
        return;
    }

    const list = state.completed[state.course] || (state.completed[state.course] = []);
    const fresh = !list.includes(id);
    let goalMet = null;
    if (fresh) {
        const gain = isChest ? 5 : 10;
        list.push(id);
        state.xp += gain;
        goalMet = addDailyXP(gain);
        if (isChest) state.gems += 20;
        touchStreak();
        saveState();
    }
    pendingLesson = null;
    closeModal(lessonModal);
    renderStats();
    renderPath();
    if (fresh && window.Fun) Fun.reward(isChest ? 'chest' : 'node');
    if (goalMet && window.Fun && Fun.goal) Fun.goal(goalMet);
});

nodes.forEach(n => n.addEventListener('click', () => onNodeClick(n)));

/* ============================================================
   LESSON PLAYER
   intro cards -> questions (wrong answers repeat at the end)
   -> result screen. Wrong answer = -1 heart.
   ============================================================ */
const player = document.getElementById('player');
const playerBody = document.getElementById('playerBody');
const playerFooter = document.getElementById('playerFooter');
const playerFeedback = document.getElementById('playerFeedback');
const playerAction = document.getElementById('playerAction');
const playerFill = document.getElementById('playerFill');
const playerHearts = document.getElementById('playerHearts');

const XP_LESSON = 15;
const XP_PERFECT_BONUS = 5;
const XP_REPLAY = 5;

let run = null;   // state of the lesson currently being played

function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

function setModalTitle(iconName, text) {
    const title = document.getElementById('lessonModalTitle');
    title.textContent = '';
    if (iconName) title.appendChild(iconEl(iconName));
    title.appendChild(document.createTextNode(text));
}

function renderHearts() {
    playerHearts.textContent = '';
    playerHearts.appendChild(iconEl('heart', 'heart-icon'));
    playerHearts.appendChild(document.createTextNode(String(state.hearts)));
}

/* ---------- Mascot ----------
   The coding robot floats in beside the player when an answer is checked
   and holds its mark: a green tick for a right answer, a friendly face
   for a wrong one with a short encouraging line. It stays on screen
   until the lesson closes, so the mark is never taken away. Purely
   decorative: the layer is aria-hidden and pointer-events none, so it
   never blocks a button or interrupts a screen reader. */
const MASCOT_PHRASES = ['Bravo!', 'Good!', 'Nice!', 'Perfect!', 'Yes!', 'You got it!'];
const MASCOT_ENCOURAGE = ['Almost!', 'Try again!', 'Keep going!', 'Not yet!', 'You can do it!'];
const mascotLayer = document.getElementById('mascotLayer');
const mascotBubble = document.getElementById('mascotBubble');

function hideMascot() {
    mascotLayer.classList.remove('show', 'pose', 'right', 'oops');
}

/* state is 'right' (green tick) or 'oops' (encouraging face). */
function showMascot(state, phrase, pose) {
    const list = state === 'oops' ? MASCOT_ENCOURAGE : MASCOT_PHRASES;
    mascotBubble.textContent = phrase || list[Math.floor(Math.random() * list.length)];
    hideMascot();
    void mascotLayer.offsetWidth;   // restart the entrance and state animations
    mascotLayer.classList.add('show', state);
    if (pose) mascotLayer.classList.add('pose');
}

function mascotCheer(phrase, pose) {
    showMascot('right', phrase, pose);
}

function mascotEncourage(phrase) {
    showMascot('oops', phrase);
}

function startLesson(id) {
    const lesson = LESSONS[id];
    run = {
        id, lesson,
        phase: 'intro',          // intro | question | done | retry | out
        introIdx: 0,
        queue: lesson.questions.slice(),
        total: lesson.questions.length,
        correct: 0,
        mistakes: 0,
        combo: 0,                // right answers in a row in this run
        bonus: 0,                // bonus XP earned by the combo
        accuracy: 0,
        pass: lesson.pass || 0,  // unit quizzes need this % to count as passed
        checked: false,
        selected: null,
        reward: 0
    };
    player.classList.remove('hidden');
    document.body.classList.add('no-scroll');
    renderPlayer();
}

function closePlayer() {
    player.classList.add('hidden');
    document.body.classList.remove('no-scroll');
    hideMascot();
    run = null;
    renderStats();
    renderPath();
}

function setFooter(mode, title, detail) {
    playerFooter.classList.remove('correct', 'incorrect');
    if (mode) playerFooter.classList.add(mode);
    playerFeedback.textContent = '';
    if (title) {
        playerFeedback.appendChild(el('strong', '', title));
        if (detail) playerFeedback.appendChild(document.createTextNode(detail));
    }
}

function renderPlayer() {
    renderHearts();
    playerBody.innerHTML = '';
    setFooter(null);
    playerAction.disabled = false;

    if (run.phase === 'intro') {
        const card = run.lesson.intro[run.introIdx];
        const wrap = el('div', 'p-card');
        const cardIcon = el('div', 'p-icon');
        cardIcon.appendChild(iconEl(card.icon));
        wrap.appendChild(cardIcon);
        wrap.appendChild(el('h2', 'p-title', card.title));
        card.text.forEach(t => wrap.appendChild(el('p', 'p-text', t)));
        if (card.code) {
            wrap.appendChild(el('div', 'p-label', 'CODE'));
            wrap.appendChild(el('pre', 'p-code', card.code));
        }
        if (card.output) {
            wrap.appendChild(el('div', 'p-label', 'WHAT YOU SEE'));
            wrap.appendChild(el('pre', 'p-output', card.output));
        }
        playerBody.appendChild(wrap);
        playerFill.style.width = '0%';
        const last = run.introIdx === run.lesson.intro.length - 1;
        playerAction.textContent = last ? "LET'S GO!" : 'CONTINUE';
        return;
    }

    if (run.phase === 'question') {
        const q = run.queue[0];
        const wrap = el('div', 'p-question');
        wrap.appendChild(el('h2', 'p-prompt', q.prompt));
        if (q.code) wrap.appendChild(el('pre', 'p-code', q.code));

        if (q.type === 'choice') {
            const list = el('div', 'p-options');
            q.options.forEach((opt, i) => {
                const b = el('button', 'p-option');
                b.type = 'button';
                b.appendChild(el('span', 'p-key', String(i + 1)));
                b.appendChild(el('span', '', opt));
                b.addEventListener('click', () => {
                    if (run.checked) return;
                    run.selected = i;
                    list.querySelectorAll('.p-option').forEach((o, j) =>
                        o.classList.toggle('selected', j === i));
                    playerAction.disabled = false;
                });
                list.appendChild(b);
            });
            wrap.appendChild(list);
        } else {
            const input = el('input', 'p-input');
            input.type = 'text';
            input.id = 'playerInput';
            input.placeholder = q.placeholder || 'Type your answer…';
            input.autocomplete = 'off';
            input.autocapitalize = 'off';
            input.spellcheck = false;
            input.addEventListener('input', () => {
                playerAction.disabled = input.value.trim() === '';
            });
            wrap.appendChild(input);
            setTimeout(() => input.focus(), 50);
        }
        playerBody.appendChild(wrap);

        playerFill.style.width = Math.round((run.correct / run.total) * 100) + '%';
        playerAction.textContent = 'CHECK';
        playerAction.disabled = true;
        return;
    }

    if (run.phase === 'retry') {
        const wrap = el('div', 'p-card');
        const retryIcon = el('div', 'p-icon');
        retryIcon.appendChild(iconEl('refresh-cw'));
        wrap.appendChild(retryIcon);
        wrap.appendChild(el('h2', 'p-title', 'Not passed yet'));
        wrap.appendChild(el('p', 'p-text',
            `You scored ${run.accuracy}%. The unit quiz needs ${run.pass}% to pass, so this unit is still open.`));
        const stats = el('div', 'p-stats');
        [[run.accuracy + '%', 'ACCURACY'], [run.mistakes, 'MISSED'], [run.pass + '%', 'TO PASS']]
            .forEach(([v, l]) => {
                const s = el('div', 'p-stat');
                s.appendChild(el('b', '', String(v)));
                s.appendChild(el('span', '', l));
                stats.appendChild(s);
            });
        wrap.appendChild(stats);
        playerBody.appendChild(wrap);
        playerFill.style.width = run.accuracy + '%';
        playerAction.textContent = 'TRY AGAIN';
        return;
    }

    if (run.phase === 'done') {
        const acc = run.accuracy;
        const wrap = el('div', 'p-card');
        const doneIcon = el('div', 'p-icon');
        doneIcon.appendChild(iconEl(run.mistakes === 0 ? 'trophy' : 'party-popper'));
        wrap.appendChild(doneIcon);
        wrap.appendChild(el('h2', 'p-title', run.lesson.doneTitle || 'Lesson complete!'));
        wrap.appendChild(el('p', 'p-text',
            run.mistakes === 0 ? 'Perfect run, no mistakes!'
            : run.pass ? 'Passed! Every lesson in this unit is now behind you.'
            : 'Nice work. Mistakes are how coders learn.'));
        const stats = el('div', 'p-stats');
        const cells = [['+' + run.reward, 'XP EARNED'], [acc + '%', 'ACCURACY'], [state.hearts, 'HEARTS LEFT']];
        if (run.bonus > 0) cells.push(['+' + run.bonus, 'COMBO BONUS']);
        cells
            .forEach(([v, l]) => {
                const s = el('div', 'p-stat');
                s.appendChild(el('b', '', String(v)));
                s.appendChild(el('span', '', l));
                stats.appendChild(s);
            });
        wrap.appendChild(stats);
        playerBody.appendChild(wrap);
        playerFill.style.width = '100%';
        playerAction.textContent = 'CONTINUE';
        return;
    }

    if (run.phase === 'out') {
        const wrap = el('div', 'p-card');
        const outIcon = el('div', 'p-icon out');
        outIcon.appendChild(iconEl('heart-crack'));
        wrap.appendChild(outIcon);
        wrap.appendChild(el('h2', 'p-title', 'Out of hearts!'));
        wrap.appendChild(el('p', 'p-text',
            'No worries. Hearts come back, or you can refill them with gems from the map. Then try this lesson again!'));
        playerBody.appendChild(wrap);
        playerAction.textContent = 'BACK TO MAP';
    }
}

/* Forgiving answer matching for "type it" questions */
function normalize(str, isCode) {
    let s = str.trim().replace(/\s+/g, ' ');
    if (isCode) {
        s = s.replace(/'/g, '"').replace(/\s*\(\s*/g, '(').replace(/\s*\)\s*/g, ')');
    }
    return s;
}

function checkAnswer() {
    const q = run.queue[0];
    let ok, shown;

    if (q.type === 'choice') {
        ok = run.selected === q.answer;
        shown = q.options[q.answer];
        const opts = playerBody.querySelectorAll('.p-option');
        opts.forEach(o => o.classList.add('locked'));
        opts[run.selected].classList.remove('selected');
        opts[run.selected].classList.add(ok ? 'right' : 'wrong');
        if (!ok) opts[q.answer].classList.add('right');
    } else {
        const input = document.getElementById('playerInput');
        const given = normalize(input.value, q.isCode);
        ok = q.answers.some(a => normalize(a, q.isCode) === given);
        shown = q.answers[0];
        input.disabled = true;
        input.classList.add(ok ? 'right' : 'wrong');
    }

    run.checked = true;

    if (ok) {
        run.correct++;
        run.combo = (run.combo || 0) + 1;
        if (run.combo >= 3) run.bonus = (run.bonus || 0) + 1;
        setFooter('correct', 'Nice!', q.explain);
        mascotCheer();
        if (window.Fun) Fun.right(run.combo);
    } else {
        run.mistakes++;
        run.combo = 0;
        spendHeart();
        saveState();
        renderStats();
        renderHearts();
        run.queue.push(q);   // asked again at the end
        setFooter('incorrect', 'Not quite. Answer: ' + shown, q.explain);
        mascotEncourage();
        if (window.Fun) Fun.wrong();
    }
    playerFill.style.width = Math.round((run.correct / run.total) * 100) + '%';
    playerAction.textContent = 'CONTINUE';
    playerAction.disabled = false;
}

function finishLesson() {
    run.accuracy = Math.round((run.correct / (run.correct + run.mistakes)) * 100);

    // A unit quiz only counts when the pass mark is reached; below it the
    // screen offers another go and the unit stays unfinished.
    if (run.pass && run.accuracy < run.pass) {
        run.phase = 'retry';
        renderPlayer();
        return;
    }

    /* Keep the best accuracy for this lesson: the teacher dashboard reads
       it as the student's record. */
    if (!state.scores) state.scores = {};
    const previousScore = state.scores[run.id];
    if (!previousScore || run.accuracy > (Number(previousScore.acc) || 0)) {
        state.scores[run.id] = { acc: run.accuracy, at: Date.now() };
    }

    const list = state.completed[state.course] || (state.completed[state.course] = []);
    const first = !list.includes(run.id);
    if (first) list.push(run.id);
    run.reward = first
        ? (run.lesson.xp || XP_LESSON) + (run.mistakes === 0 ? XP_PERFECT_BONUS : 0)
        : XP_REPLAY;
    run.reward += run.bonus || 0;
    state.xp += run.reward;
    const goalMet = addDailyXP(run.reward);
    touchStreak();
    saveState();
    renderStats();
    run.phase = 'done';
    renderPlayer();
    mascotCheer(run.mistakes === 0 ? 'Bravo! Perfect run!' : 'Bravo!', 'pose');
    if (window.Fun) Fun.finish(run);
    if (goalMet && window.Fun && Fun.goal) Fun.goal(goalMet);

    // Guests are invited to save this progress to an account.
    if (!state.user) openModal(authModal);
}

playerAction.addEventListener('click', () => {
    if (!run) return;

    if (run.phase === 'intro') {
        if (run.introIdx < run.lesson.intro.length - 1) run.introIdx++;
        else run.phase = 'question';
        renderPlayer();
    } else if (run.phase === 'question') {
        if (!run.checked) { checkAnswer(); return; }
        run.queue.shift();
        run.checked = false;
        run.selected = null;
        if (state.hearts <= 0 && run.mistakes > 0 && run.correct < run.total) {
            run.phase = 'out';
            renderPlayer();
        } else if (run.queue.length === 0) {
            finishLesson();
        } else {
            renderPlayer();
        }
    } else if (run.phase === 'retry') {
        startLesson(run.id);   // fresh queue, same quiz
    } else {
        closePlayer();   // done / out
    }
});

document.getElementById('playerQuit').addEventListener('click', () => {
    if (!run) return;
    if (run.phase === 'done' || run.phase === 'out' ||
        confirm('Quit this lesson? Your progress in it will be lost.')) closePlayer();
});

/* Keyboard: Enter = Check/Continue, 1-4 pick an answer */
document.addEventListener('keydown', e => {
    if (!run || player.classList.contains('hidden')) return;
    if (e.key === 'Enter' && !playerAction.disabled) {
        e.preventDefault();
        playerAction.click();
    } else if (run.phase === 'question' && !run.checked && /^[1-9]$/.test(e.key)
               && run.queue[0].type === 'choice' && e.target.tagName !== 'INPUT') {
        const opts = playerBody.querySelectorAll('.p-option');
        if (opts[+e.key - 1]) opts[+e.key - 1].click();
    }
});

/* ---------- Cart badge (kept from main site) ---------- */
const cartCountElement = document.getElementById('cartCount');
function updateCartCount(newCount) { cartCountElement.textContent = newCount; }
function addToCart() { updateCartCount(parseInt(cartCountElement.textContent || '0', 10) + 1); }

/* ---------- Init ---------- */
adoptLegacyDaily();
normalizeHearts();
const heartsHealedOnLoad = refillHearts();
hydrateIcons();
renderStats();
renderCourseSelector();
renderPath();
if (heartsHealedOnLoad) saveState();
restoreCloudAccount();

/* The countdown ticks in the stats bar, and a heart appears as soon as
   its 30 minutes are up — even if the tab was closed in between. */
setInterval(() => {
    const grew = refillHearts();
    if (grew) saveState();
    renderStats();
}, 5000);
