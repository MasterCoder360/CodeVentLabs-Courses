/* ============================================================
   CodeVent Labs — teacher dashboard (teacher.html)

   A teacher account sees its class code, its students, and the
   lessons it has opened early for each one. The Worker has the final
   say: it answers 401 when nobody is signed in, 403 for a learner or
   student account, and 200 only for a teacher (or the site owner).
   ============================================================ */

const loadingEl = document.getElementById('teacherLoading');
const deniedEl = document.getElementById('teacherDenied');
const panelEl = document.getElementById('teacherPanel');
const errorEl = document.getElementById('teacherError');
const listEl = document.getElementById('studentList');
const emptyEl = document.getElementById('studentEmpty');
const countEl = document.getElementById('studentCount');
const codeEl = document.getElementById('classCode');
const codeNote = document.getElementById('codeNote');
const codeTitle = document.getElementById('codeTitle');
const codeRefresh = document.getElementById('codeRefresh');
const refreshBtn = document.getElementById('teacherRefresh');
const deniedTitle = document.getElementById('deniedTitle');
const deniedText = document.getElementById('deniedText');
const deniedAction = document.getElementById('deniedAction');

const UNITS = 6;
let students = [];
let busy = false;

/* The course path, in map order. Only ids that have real lesson content
   are shown, because those are the ones worth opening early. */
function courseUnits() {
    const units = [];
    for (let unit = 1; unit <= UNITS; unit++) {
        const ids = [
            'l' + unit + '-1',
            'l' + unit + '-2',
            'l' + unit + '-3',
            'practice-u' + unit,
            'chest-u' + unit,
            'trophy-u' + unit,
        ].filter(id => LESSONS[id]);
        if (ids.length) units.push({ unit, ids });
    }
    return units;
}

const UNITS_WITH_LESSONS = courseUnits();

function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
}

function formatDate(value) {
    if (!value) return '—';
    try {
        return new Date(value).toLocaleDateString(undefined, {
            month: 'short', day: 'numeric', year: 'numeric',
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
        deniedText.textContent = 'This page belongs to teachers. Sign in with your teacher account to see it.';
        deniedAction.textContent = 'SIGN IN';
        deniedAction.href = 'account.html';
    } else {
        deniedTitle.textContent = 'Teachers only';
        deniedText.textContent = 'Your account is not a teacher account yet. Ask the site owner to set it to Teacher.';
        deniedAction.textContent = 'GO TO YOUR ACCOUNT';
        deniedAction.href = 'account.html';
    }
    hydrateIcons(deniedEl);
    window.scrollTo({ top: 0 });
}

/* ---------- One student ---------- */
function statCell(icon, value, label) {
    const cell = el('div', 'student-stat');
    cell.appendChild(iconEl(icon));
    cell.appendChild(el('b', '', String(value)));
    cell.appendChild(el('span', '', label));
    return cell;
}

function lessonRow(student, id) {
    const done = student.completed.includes(id);
    const open = student.unlocked.includes(id);
    const score = student.scores[id];
    const lesson = LESSONS[id];

    const row = el('li', 'unlock-row' + (done ? ' done' : open ? ' open' : ''));

    const name = el('span', 'unlock-name', lesson ? lesson.title : id);
    row.appendChild(name);

    const chip = el('span', 'unlock-chip',
        done ? 'DONE' : open ? 'OPEN' : 'LOCKED');
    if (score) chip.textContent = 'DONE · ' + Math.round(Number(score.acc) || 0) + '%';
    row.appendChild(chip);

    if (!done) {
        const button = el('button', 'grant-btn unlock-btn', open ? 'LOCK' : 'UNLOCK');
        button.type = 'button';
        button.title = (open ? 'Close ' : 'Open ') + (lesson ? lesson.title : id) + ' for ' + student.name;
        /* An open lesson is closed (locked: true), a locked one is opened
           (locked: false). */
        button.addEventListener('click', () => setUnlock(student, id, open, button));
        row.appendChild(button);
    } else {
        row.appendChild(el('span', 'unlock-gap'));
    }
    return row;
}

function studentCard(student) {
    const card = el('article', 'student-card');

    const head = el('div', 'student-head');
    const who = el('div', 'student-who');
    who.appendChild(el('h3', 'student-name', student.name || 'Student'));
    who.appendChild(el('span', 'student-email', student.email || ''));
    if (student.teacherName) {
        who.appendChild(el('span', 'student-teacher', 'Student of ' + student.teacherName));
    }
    head.appendChild(who);

    const stats = el('div', 'student-stats');
    stats.appendChild(statCell('book', student.lessons, 'lessons'));
    stats.appendChild(statCell('check', student.accuracy === null ? '—' : student.accuracy + '%', 'accuracy'));
    stats.appendChild(statCell('zap', student.xp, 'XP'));
    stats.appendChild(statCell('flame', student.streak, 'day streak'));
    head.appendChild(stats);
    card.appendChild(head);

    card.appendChild(el('p', 'student-meta',
        'Last active ' + formatDate(student.lastActive)
        + ' · ' + student.unlocked.length + ' lesson'
        + (student.unlocked.length === 1 ? '' : 's') + ' opened early'));

    const details = el('details', 'student-lessons');
    details.appendChild(el('summary', '', 'Lessons and early unlocks'));

    UNITS_WITH_LESSONS.forEach(({ unit, ids }) => {
        const block = el('div', 'unit-block');
        block.appendChild(el('h4', 'unit-title', 'Unit ' + unit));
        const list = el('ul', 'unlock-list');
        ids.forEach(id => list.appendChild(lessonRow(student, id)));
        block.appendChild(list);
        details.appendChild(block);
    });

    card.appendChild(details);
    return card;
}

function renderStudents() {
    listEl.innerHTML = '';
    students.forEach(student => listEl.appendChild(studentCard(student)));

    emptyEl.hidden = students.length > 0;
    countEl.textContent = students.length
        ? students.length + ' student' + (students.length === 1 ? '' : 's')
        : 'No students yet';
    hydrateIcons(listEl);
}

/* ---------- Open or close one lesson ---------- */
async function setUnlock(student, lessonId, locked, button) {
    if (busy) return;
    busy = true;
    hideError();
    button.disabled = true;
    try {
        const data = await CLOUD.teacherUnlock(student.id, lessonId, locked);
        student.unlocked = Array.isArray(data.unlocked) ? data.unlocked : student.unlocked;
        renderStudents();
    } catch (err) {
        showError(err.message || 'Could not change that lesson.');
        button.disabled = false;
    } finally {
        busy = false;
    }
}

/* ---------- Load ---------- */
function showPanel(data) {
    hideError();
    students = Array.isArray(data.students) ? data.students : [];

    loadingEl.hidden = true;
    deniedEl.classList.add('hidden');
    panelEl.classList.remove('hidden');

    codeTitle.textContent = data.classCode ? 'Your class code' : 'Class code';
    codeEl.textContent = data.classCode || '—';
    codeRefresh.hidden = !data.classCode;
    if (!data.classCode) {
        codeNote.textContent = 'The site owner has not given this account a class code yet.';
    } else if (data.admin) {
        codeNote.textContent = 'You are signed in as the site owner. Students of every teacher are listed below.';
    } else {
        codeNote.textContent = 'Joining gives a student no heart limit and every unit free.';
    }

    renderStudents();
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
        showPanel(await CLOUD.teacherOverview());
    } catch (err) {
        if (err.status === 401) {
            CLOUD.forget();
            showDenied('signed-out');
        } else if (err.status === 403) {
            showDenied('not-teacher');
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
codeRefresh.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    hideError();
    codeRefresh.disabled = true;
    try {
        const data = await CLOUD.teacherCode();
        codeEl.textContent = data.classCode || '—';
    } catch (err) {
        showError(err.message || 'Could not make a new code.');
    } finally {
        busy = false;
        codeRefresh.disabled = false;
    }
});

hydrateIcons();
load();
