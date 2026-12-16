/* ============================================================
   CodeVent Labs — teacher dashboard (teacher.html)

   A teacher account sees its classes (each with its own code and
   leaderboard), its students, the lessons it has opened early, and can
   run a Live Quiz for the class. The Worker has the final say: it
   answers 401 when nobody is signed in, 403 for a learner or student
   account, and 200 only for a teacher (or the site owner).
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

const classSelect = document.getElementById('classSelect');
const classNewBtn = document.getElementById('classNewBtn');
const className = document.getElementById('className');
const classCreate = document.getElementById('classCreate');
const classHint = document.getElementById('classHint');

const boardEl = document.getElementById('leaderboard');
const boardEmpty = document.getElementById('leaderboardEmpty');
const boardSub = document.getElementById('leaderboardSub');

const assignTitle = document.getElementById('assignTitle');
const assignDue = document.getElementById('assignDue');
const assignNotes = document.getElementById('assignNotes');
const assignPicker = document.getElementById('assignPicker');
const assignCreate = document.getElementById('assignCreate');
const assignCancel = document.getElementById('assignCancel');
const assignList = document.getElementById('assignList');
const assignEmpty = document.getElementById('assignEmpty');

const announceBody = document.getElementById('announceBody');
const announceSend = document.getElementById('announceSend');
const announceList = document.getElementById('announceList');
const announceEmpty = document.getElementById('announceEmpty');
const exportBtn = document.getElementById('teacherExport');

const quizUnit = document.getElementById('quizUnit');
const quizTitle = document.getElementById('quizTitle');
const quizStart = document.getElementById('quizStart');
const quizOwnToggle = document.getElementById('quizOwnToggle');
const ownQuiz = document.getElementById('ownQuiz');
const ownPrompt = document.getElementById('ownPrompt');
const ownOptions = document.getElementById('ownOptions');
const ownAdd = document.getElementById('ownAdd');
const ownStart = document.getElementById('ownStart');
const ownList = document.getElementById('ownList');

const hostCard = document.getElementById('liveHostCard');
const liveTitle = document.getElementById('liveTitle');
const liveCode = document.getElementById('liveCode');
const liveJoinLink = document.getElementById('liveJoinLink');
const liveProgress = document.getElementById('liveProgress');
const liveQuestion = document.getElementById('liveQuestion');
const liveOptions = document.getElementById('liveOptions');
const liveTimer = document.getElementById('liveTimer');
const liveBegin = document.getElementById('liveBegin');
const liveReveal = document.getElementById('liveReveal');
const liveNext = document.getElementById('liveNext');
const liveRestart = document.getElementById('liveRestart');
const liveEnd = document.getElementById('liveEnd');
const livePlayers = document.getElementById('livePlayers');
const livePlayerCount = document.getElementById('livePlayerCount');
const liveClose = document.getElementById('liveClose');

const UNITS = 6;
let classes = [];
let classId = '';
let classLabel = 'class';
let students = [];
let busy = false;
let editingId = null;
let lastAssignments = [];

/* ---------- Classes ---------- */
function unitOptions() {
    const units = [];
    for (let unit = 1; unit <= UNITS; unit++) {
        const ids = lessonIdsForUnit(unit);
        if (ids.length) units.push({ unit, ids });
    }
    return units;
}

function lessonIdsForUnit(unit) {
    return ['l' + unit + '-1', 'l' + unit + '-2', 'l' + unit + '-3', 'practice-u' + unit]
        .filter(id => LESSONS[id]);
}

function fillQuizUnits() {
    quizUnit.innerHTML = '';
    unitOptions().forEach(({ unit }) => {
        const option = document.createElement('option');
        option.value = String(unit);
        option.textContent = 'Unit ' + unit;
        quizUnit.appendChild(option);
    });
}

/* A ready-made quiz for a unit: every multiple-choice question in that
   unit's lessons, turned into one game question each. */
function unitQuestions(unit) {
    const list = [];
    lessonIdsForUnit(unit).forEach(id => {
        const lesson = LESSONS[id] || {};
        (lesson.questions || []).forEach(question => {
            if (question.type !== 'choice') return;
            const options = (question.options || []).slice(0, 4);
            if (options.length < 2) return;
            if (!Number.isInteger(question.answer) || question.answer >= options.length) return;
            list.push({
                prompt: question.prompt,
                options,
                answer: question.answer,
                time: 20,
            });
        });
    });
    return list.slice(0, 20);
}

const UNITS_WITH_LESSONS = unitOptions();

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

    row.appendChild(el('span', 'unlock-name', lesson ? lesson.title : id));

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

    /* A certificate for this student. It opens on certificate.html and
       shows the teacher's name. */
    const certButton = el('button', 'btn-secondary student-cert', 'CERTIFICATE');
    certButton.type = 'button';
    certButton.title = 'Make a certificate for ' + (student.name || 'this student');
    certButton.addEventListener('click', () => issueCertificate(student, certButton));
    who.appendChild(certButton);

    /* With more than one class, a student can move to another one. */
    if (classes.length > 1) {
        const move = el('select', 'student-move');
        move.setAttribute('aria-label', 'Class of ' + (student.name || 'student'));
        classes.forEach(row => {
            const option = document.createElement('option');
            option.value = row.id;
            option.textContent = row.name;
            option.selected = row.id === classId;
            move.appendChild(option);
        });
        move.addEventListener('change', () => moveStudent(student, move.value));
        who.appendChild(move);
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

/* ---------- Leaderboard ---------- */
function renderLeaderboard(rows) {
    boardEl.innerHTML = '';
    rows.forEach(row => {
        const item = el('li', 'board-row rank-' + Math.min(row.rank, 4));
        item.appendChild(el('span', 'board-rank', '#' + row.rank));
        item.appendChild(el('span', 'board-name', row.name));
        item.appendChild(el('span', 'board-stat', row.xp + ' XP'));
        item.appendChild(el('span', 'board-stat', row.lessons + ' lessons'));
        item.appendChild(el('span', 'board-stat', row.accuracy === null ? '—' : row.accuracy + '%'));
        boardEl.appendChild(item);
    });
    boardEmpty.hidden = rows.length > 0;
    boardSub.textContent = rows.length
        ? rows.length + ' student' + (rows.length === 1 ? '' : 's') + ' ranked by XP, then by lessons finished'
        : 'Ranked by XP, then by lessons finished.';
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

/* ---------- Certificates ---------- */
async function issueCertificate(student, button) {
    if (busy) return;
    const tab = window.open('about:blank', '_blank');
    busy = true;
    hideError();
    button.disabled = true;
    try {
        const data = await CLOUD.teacherIssueCertificate(student.id);
        const cert = data.certificate || {};
        const url = 'certificate.html?id=' + encodeURIComponent(cert.id || '');
        if (tab) tab.location.href = url;
        const holder = button.parentNode;
        const old = holder.querySelector('.student-cert-link');
        if (old) old.remove();
        const link = el('a', 'student-cert-link', 'OPEN CERTIFICATE');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener';
        holder.appendChild(link);
    } catch (err) {
        if (tab) tab.close();
        showError(err.message || 'Could not make that certificate.');
    } finally {
        busy = false;
        button.disabled = false;
    }
}

async function moveStudent(student, nextClassId) {
    if (busy || !nextClassId || nextClassId === classId) return;
    busy = true;
    hideError();
    try {
        await CLOUD.moveStudent(student.id, nextClassId);
        await load();
    } catch (err) {
        showError(err.message || 'Could not move that student.');
    } finally {
        busy = false;
    }
}

/* ---------- Classes ---------- */
function fillClassSelect() {
    classSelect.innerHTML = '';
    classes.forEach(row => {
        const option = document.createElement('option');
        option.value = row.id;
        option.textContent = row.name + (row.students === undefined ? '' : ' · ' + row.students);
        option.selected = row.id === classId;
        classSelect.appendChild(option);
    });
    classSelect.hidden = classes.length < 2;
}

function showCode(row) {
    if (!row) {
        codeEl.textContent = '—';
        codeTitle.textContent = 'Class code';
        return;
    }
    codeTitle.textContent = row.name + ' code';
    codeEl.textContent = row.code || '—';
}

/* ---------- Load ---------- */
function showPanel(data) {
    hideError();
    students = Array.isArray(data.students) ? data.students : [];

    loadingEl.hidden = true;
    deniedEl.classList.add('hidden');
    panelEl.classList.remove('hidden');

    classes = Array.isArray(data.classes) && data.classes.length
        ? data.classes
        : (data.classCode ? [{ id: data.classId || '', name: data.className || 'My class', code: data.classCode }] : []);
    classId = data.classId || (classes[0] && classes[0].id) || '';
    fillClassSelect();

    const chosen = classes.find(row => row.id === classId) || classes[0] || null;
    classLabel = (chosen && chosen.name) || data.className || 'class';
    showCode(chosen);
    codeRefresh.hidden = !chosen;

    if (!chosen) {
        codeNote.textContent = 'The site owner has not given this account a class yet.';
    } else if (data.admin) {
        codeNote.textContent = 'You are signed in as the site owner. Students of every teacher are listed below.';
    } else {
        codeNote.textContent = 'Joining gives a student no heart limit and every unit free.';
    }
    classHint.textContent = classes.length > 1
        ? 'Pick a class above. Each code joins that class only.'
        : 'A student joins this class with its code from their account page.';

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
        const data = await CLOUD.teacherOverview(classId ? { classId } : {});
        showPanel(data);
        await loadLeaderboard();
        assignEmpty.textContent = 'No assignments in this class yet.';
        await loadAssignments();
        await loadAnnouncements();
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

async function loadLeaderboard() {
    try {
        const data = await CLOUD.classLeaderboard(classId);
        renderLeaderboard(Array.isArray(data.leaderboard) ? data.leaderboard : []);
    } catch (err) {
        renderLeaderboard([]);
    }
}

/* ---------- Assignments ---------- */
function lessonTitle(id) {
    return (LESSONS[id] && LESSONS[id].title) || id;
}

function formatDue(ms) {
    if (!ms) return 'No due date';
    try {
        return 'Due ' + new Date(ms).toLocaleDateString(undefined, {
            month: 'short', day: 'numeric', year: 'numeric',
        });
    } catch {
        return 'No due date';
    }
}

function pickedLessons() {
    return Array.from(document.querySelectorAll('#assignPicker .assign-lesson:checked'))
        .map(input => input.value);
}

function updateAssignChosen() {
    const summary = assignPicker.querySelector('summary');
    if (!summary) return;
    const count = pickedLessons().length;
    summary.textContent = count
        ? 'Lessons (' + count + ' picked)'
        : 'Choose lessons';
}

function renderAssignPicker() {
    assignPicker.innerHTML = '';
    const details = el('details', 'assign-choose');
    details.appendChild(el('summary', '', 'Choose lessons'));

    const grid = el('div', 'assign-units');
    UNITS_WITH_LESSONS.forEach(({ unit, ids }) => {
        const block = el('div', 'assign-unit');
        block.appendChild(el('h4', 'unit-title', 'Unit ' + unit));
        const list = el('div', 'assign-options');
        ids.forEach(id => {
            const label = el('label', 'assign-opt');
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.className = 'assign-lesson';
            input.value = id;
            input.addEventListener('change', updateAssignChosen);
            label.appendChild(input);
            label.appendChild(el('span', '', lessonTitle(id)));
            list.appendChild(label);
        });
        block.appendChild(list);
        grid.appendChild(block);
    });

    details.appendChild(grid);
    assignPicker.appendChild(details);
}

function renderAssignments(rows) {
    assignList.innerHTML = '';
    assignEmpty.hidden = rows.length > 0;

    rows.forEach(row => {
        const card = el('article', 'assign-item');

        const top = el('div', 'assign-top');
        const info = el('div', 'assign-info');
        info.appendChild(el('h3', 'assign-name', row.title));
        const due = el('p', 'assign-due', formatDue(row.dueAt));
        if (row.dueAt && row.dueAt < Date.now() && row.doneCount < row.studentCount) {
            due.classList.add('overdue');
            due.textContent += ' · past due';
        }
        info.appendChild(due);
        top.appendChild(info);

        const actions = el('div', 'assign-actions');
        const edit = el('button', 'grant-btn assign-edit', 'EDIT');
        edit.type = 'button';
        edit.addEventListener('click', () => startEditAssignment(row));
        actions.appendChild(edit);
        const remove = el('button', 'grant-btn assign-del', 'DELETE');
        remove.type = 'button';
        remove.addEventListener('click', () => deleteAssignment(row.id, remove));
        actions.appendChild(remove);
        top.appendChild(actions);
        card.appendChild(top);

        if (row.notes) card.appendChild(el('p', 'assign-notes', row.notes));

        const chips = el('div', 'assign-chips');
        row.lessonIds.forEach(id => chips.appendChild(el('span', 'assign-chip', lessonTitle(id))));
        card.appendChild(chips);

        const total = row.lessonIds.length;
        card.appendChild(el('p', 'assign-summary',
            row.studentCount
                ? row.doneCount + ' of ' + row.studentCount + ' student'
                    + (row.studentCount === 1 ? '' : 's') + ' done'
                : 'No students in this class yet.'));

        if (row.studentCount) {
            const list = el('ul', 'assign-students');
            (row.students || []).forEach(student => {
                const item = el('li', 'assign-student');
                const line = el('div', 'assign-student-line');
                line.appendChild(el('span', 'assign-student-name', student.name));
                line.appendChild(el('span', 'assign-student-count', student.done + '/' + student.total));
                const state = student.complete ? 'DONE' : student.done > 0 ? 'IN PROGRESS' : 'NOT STARTED';
                const chip = el('span', 'assign-state '
                    + (student.complete ? 'ok' : student.done > 0 ? 'part' : 'none'), state);
                line.appendChild(chip);
                item.appendChild(line);

                if (student.complete && (student.note || student.link)) {
                    const noteBox = el('div', 'assign-student-note');
                    if (student.note) noteBox.appendChild(el('p', 'assign-note-text', student.note));
                    if (student.link) {
                        const anchor = el('a', 'assign-note-link', student.link);
                        anchor.href = student.link;
                        anchor.target = '_blank';
                        anchor.rel = 'noopener noreferrer';
                        noteBox.appendChild(anchor);
                    }
                    item.appendChild(noteBox);
                }
                list.appendChild(item);
            });
            card.appendChild(list);
        }

        assignList.appendChild(card);
    });
}

async function loadAssignments() {
    try {
        const data = await CLOUD.teacherAssignments(classId);
        lastAssignments = Array.isArray(data.assignments) ? data.assignments : [];
        renderAssignments(lastAssignments);
    } catch (err) {
        lastAssignments = [];
        renderAssignments([]);
        assignEmpty.textContent = err.message || 'Could not load the assignments.';
        assignEmpty.hidden = false;
    }
}

/* ---------- Edit an assignment ---------- */
function dateInputValue(ms) {
    if (!ms) return '';
    const date = new Date(ms);
    const pad = n => String(n).padStart(2, '0');
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

function resetAssignForm() {
    editingId = null;
    assignTitle.value = '';
    assignDue.value = '';
    assignNotes.value = '';
    assignCreate.textContent = 'GIVE ASSIGNMENT';
    assignCancel.hidden = true;
    renderAssignPicker();
}

function startEditAssignment(row) {
    editingId = row.id;
    assignTitle.value = row.title || '';
    assignDue.value = dateInputValue(row.dueAt);
    assignNotes.value = row.notes || '';
    renderAssignPicker();
    const picked = row.lessonIds || [];
    assignPicker.querySelectorAll('.assign-lesson').forEach(input => {
        input.checked = picked.includes(input.value);
    });
    const details = assignPicker.querySelector('details');
    if (details && picked.length) details.open = true;
    updateAssignChosen();
    assignCreate.textContent = 'SAVE CHANGES';
    assignCancel.hidden = false;
    assignTitle.scrollIntoView({ behavior: 'smooth', block: 'center' });
    assignTitle.focus();
}

/* ---------- Class announcements ---------- */
function renderAnnouncements(rows) {
    announceList.innerHTML = '';
    announceEmpty.hidden = rows.length > 0;
    rows.forEach(row => {
        const item = el('article', 'announce-item');
        const top = el('div', 'announce-item-top');
        const body = el('p', 'announce-body', row.body);
        top.appendChild(body);
        const remove = el('button', 'grant-btn announce-del', 'DELETE');
        remove.type = 'button';
        remove.addEventListener('click', () => deleteAnnouncement(row.id, remove));
        top.appendChild(remove);
        item.appendChild(top);
        item.appendChild(el('p', 'announce-date', formatDate(row.createdAt)));
        announceList.appendChild(item);
    });
}

async function loadAnnouncements() {
    try {
        const data = await CLOUD.teacherAnnouncements(classId);
        renderAnnouncements(Array.isArray(data.announcements) ? data.announcements : []);
    } catch (err) {
        renderAnnouncements([]);
        announceEmpty.textContent = err.message || 'Could not load the announcements.';
        announceEmpty.hidden = false;
    }
}

async function deleteAnnouncement(announcementId, button) {
    if (busy) return;
    if (!confirm('Delete this announcement for the whole class?')) return;
    busy = true;
    hideError();
    button.disabled = true;
    try {
        await CLOUD.deleteAnnouncement(announcementId);
        announceEmpty.textContent = 'No announcements in this class yet.';
        await loadAnnouncements();
    } catch (err) {
        showError(err.message || 'Could not delete that announcement.');
        button.disabled = false;
    } finally {
        busy = false;
    }
}

/* ---------- Export the class as a CSV file ---------- */
function csvCell(value) {
    const text = String(value === undefined || value === null ? '' : value);
    return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function exportCsv() {
    if (!students.length) {
        showError('There are no students to export yet.');
        return;
    }
    hideError();
    const header = ['Name', 'Email', 'Lessons finished', 'Accuracy %', 'XP',
        'Day streak', 'Last active', 'Assignments done', 'Assignment notes'];
    const lines = [header.map(csvCell).join(',')];
    students.forEach(student => {
        let done = 0;
        const notes = [];
        lastAssignments.forEach(row => {
            const entry = (row.students || []).find(item => item.id === student.id);
            if (!entry) return;
            if (entry.complete) done++;
            if (entry.complete && (entry.note || entry.link)) {
                notes.push(row.title + ': ' + [entry.note, entry.link].filter(Boolean).join(' '));
            }
        });
        lines.push([
            student.name || 'Student',
            student.email || '',
            student.lessons || 0,
            student.accuracy === null ? '' : student.accuracy,
            student.xp || 0,
            student.streak || 0,
            student.lastActive || '',
            done + ' of ' + lastAssignments.length,
            notes.join(' | '),
        ].map(csvCell).join(','));
    });
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = String(classLabel || 'class').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase() + '-progress.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dueTimestamp(value) {
    if (!value) return 0;
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!parts) return NaN;
    const date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 23, 59, 59, 999);
    return date.getTime();
}

async function deleteAssignment(assignmentId, button) {
    if (busy) return;
    if (!confirm('Delete this assignment for the whole class?')) return;
    busy = true;
    hideError();
    button.disabled = true;
    try {
        await CLOUD.deleteAssignment(assignmentId);
        await loadAssignments();
    } catch (err) {
        showError(err.message || 'Could not delete that assignment.');
        button.disabled = false;
    } finally {
        busy = false;
    }
}

/* ---------- Live Quiz ---------- */
let live = null;
let liveTimerId = null;

function stopLivePoll() {
    if (liveTimerId) clearInterval(liveTimerId);
    liveTimerId = null;
}

function startLivePoll() {
    stopLivePoll();
    liveTimerId = setInterval(pollLive, 1200);
}

function showHost(hidden) {
    hostCard.hidden = hidden;
}

async function createGame(questions, title) {
    if (busy) return;
    if (!questions.length) {
        showError('There are no questions ready for that quiz yet.');
        return;
    }
    busy = true;
    hideError();
    try {
        const data = await CLOUD.liveCreate({
            classId: classId || null,
            title: title || (quizUnit.options[quizUnit.selectedIndex] ? 'Unit ' + quizUnit.value + ' quiz' : 'Class quiz'),
            questions,
        });
        live = { gameId: data.gameId, code: data.code, title: data.title };
        liveTitle.textContent = data.title;
        liveCode.textContent = data.code;
        liveJoinLink.textContent = location.origin + '/live.html?code=' + data.code;
        showHost(false);
        hostCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
        await pollLive();
        startLivePoll();
    } catch (err) {
        showError(err.message || 'Could not start the quiz.');
    } finally {
        busy = false;
    }
}

function optionRow(text, index, count, correct, chosen) {
    const row = el('li', 'live-option' + (correct === true ? ' correct' : ''));
    row.appendChild(el('span', 'live-option-key', 'ABCD'[index] || String(index + 1)));
    row.appendChild(el('span', 'live-option-text', text));
    if (count !== null && count !== undefined) {
        row.appendChild(el('span', 'live-option-count', String(count)));
    }
    if (chosen) row.classList.add('chosen');
    return row;
}

function renderHost(data) {
    const phase = data.phase;
    const total = data.total || 0;
    const index = (data.game && data.game.index) || 0;

    livePlayerCount.textContent = '(' + data.players.length + ')';
    livePlayers.innerHTML = '';
    data.players.slice(0, 12).forEach(player => {
        const item = el('li', 'live-player');
        item.appendChild(el('span', 'live-player-rank', '#' + player.rank));
        item.appendChild(el('span', 'live-player-name', player.name));
        item.appendChild(el('span', 'live-player-score', String(player.score)));
        livePlayers.appendChild(item);
    });

    liveBegin.hidden = phase !== 'lobby';
    liveReveal.hidden = phase !== 'question';
    liveNext.hidden = phase !== 'reveal';
    liveEnd.hidden = phase !== 'question' && phase !== 'reveal';
    liveRestart.hidden = phase !== 'final';

    if (phase === 'lobby') {
        liveProgress.textContent = 'Lobby · ' + total + ' question' + (total === 1 ? '' : 's');
        liveQuestion.textContent = data.players.length
            ? 'Ready when you are.'
            : 'Waiting for players…';
        liveOptions.innerHTML = '';
        liveTimer.textContent = '';
        return;
    }

    if (phase === 'final') {
        liveProgress.textContent = 'Finished · ' + total + ' question' + (total === 1 ? '' : 's');
        const winner = data.players[0];
        liveQuestion.textContent = winner ? winner.name + ' wins with ' + winner.score + ' points!' : 'No players joined.';
        liveOptions.innerHTML = '';
        liveTimer.textContent = '';
        return;
    }

    const question = data.question;
    if (!question) return;

    liveProgress.textContent = 'Question ' + (index + 1) + ' of ' + total;
    liveQuestion.textContent = question.prompt;
    liveOptions.innerHTML = '';
    question.options.forEach((option, i) => {
        const correct = phase === 'reveal' || phase === 'final'
            ? i === question.answer
            : null;
        liveOptions.appendChild(optionRow(option, i, data.counts[i] || 0, correct, false));
    });

    if (phase === 'reveal') {
        liveTimer.textContent = data.answered + ' answer' + (data.answered === 1 ? '' : 's') + ' in';
    } else {
        updateTimer(data.game.deadline);
    }
}

let serverOffset = 0;

function updateTimer(deadline) {
    if (!deadline) {
        liveTimer.textContent = '';
        return;
    }
    const left = Math.max(0, Math.round((deadline - (Date.now() + serverOffset)) / 1000));
    liveTimer.textContent = left > 0 ? left + 's left' : 'Time is up';
}

setInterval(() => {
    if (live && hostCard && !hostCard.hidden && liveStateCache && liveStateCache.phase === 'question') {
        updateTimer(liveStateCache.game.deadline);
    }
}, 500);

let liveStateCache = null;

async function pollLive() {
    if (!live) return;
    try {
        const data = await CLOUD.liveHost(live.gameId);
        liveStateCache = data;
        serverOffset = (data.now || Date.now()) - Date.now();
        renderHost(data);
    } catch (err) {
        stopLivePoll();
        showError(err.message || 'Lost the live quiz. Reload the page.');
    }
}

async function controlGame(action) {
    if (busy || !live) return;
    busy = true;
    hideError();
    try {
        await CLOUD.liveControl(live.gameId, action);
        await pollLive();
    } catch (err) {
        showError(err.message || 'Could not change the quiz.');
    } finally {
        busy = false;
    }
}

function closeLive() {
    stopLivePoll();
    live = null;
    liveStateCache = null;
    showHost(true);
}

/* ---------- Your own quiz ---------- */
const ownQuestions = [];

function renderOwnList() {
    ownList.innerHTML = '';
    ownQuestions.forEach((question, index) => {
        const item = el('li', 'own-item');
        item.appendChild(el('span', 'own-item-text',
            (index + 1) + '. ' + question.prompt + ' → ' + question.options[question.answer]));
        const remove = el('button', 'own-remove', 'REMOVE');
        remove.type = 'button';
        remove.addEventListener('click', () => {
            ownQuestions.splice(index, 1);
            renderOwnList();
        });
        item.appendChild(remove);
        ownList.appendChild(item);
    });
}

function readOwnQuestion() {
    const prompt = ownPrompt.value.trim();
    if (!prompt) {
        showError('Type the question first.');
        return null;
    }
    const inputs = Array.from(ownOptions.querySelectorAll('.own-option'));
    const options = inputs.map(input => input.value.trim()).filter(Boolean);
    if (options.length < 2) {
        showError('Type at least two answers.');
        return null;
    }
    const picked = Number((ownOptions.querySelector('input[name="ownAnswer"]:checked') || {}).value);
    const chosenText = inputs[picked] ? inputs[picked].value.trim() : '';
    const answer = chosenText ? options.indexOf(chosenText) : -1;
    if (answer < 0) {
        showError('Mark one answer as correct, and give it text.');
        return null;
    }
    return { prompt, options, answer, time: 20 };
}

function clearOwnForm() {
    ownPrompt.value = '';
    ownOptions.querySelectorAll('.own-option').forEach(input => { input.value = ''; });
    ownOptions.querySelector('input[name="ownAnswer"]').checked = true;
}

/* ---------- Wire up ---------- */
refreshBtn.addEventListener('click', load);
classSelect.addEventListener('change', () => {
    classId = classSelect.value;
    hideError();
    resetAssignForm();
    announceEmpty.textContent = 'No announcements in this class yet.';
    load();
});

classNewBtn.addEventListener('click', () => {
    className.hidden = false;
    classCreate.hidden = false;
    className.focus();
});

classCreate.addEventListener('click', async () => {
    const name = className.value.trim();
    if (!name) {
        showError('Give the class a name.');
        return;
    }
    classCreate.disabled = true;
    hideError();
    try {
        const data = await CLOUD.createClass(name);
        className.value = '';
        className.hidden = true;
        classCreate.hidden = true;
        classId = data.class ? data.class.id : classId;
        await load();
    } catch (err) {
        showError(err.message || 'Could not make that class.');
    } finally {
        classCreate.disabled = false;
    }
});

codeRefresh.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    hideError();
    codeRefresh.disabled = true;
    try {
        const data = await CLOUD.teacherCode(classId);
        const chosen = classes.find(row => row.id === (data.classId || classId));
        if (chosen) chosen.code = data.classCode;
        showCode(chosen);
    } catch (err) {
        showError(err.message || 'Could not make a new code.');
    } finally {
        busy = false;
        codeRefresh.disabled = false;
    }
});

quizStart.addEventListener('click', () => {
    const unit = Number(quizUnit.value) || 1;
    createGame(unitQuestions(unit), quizTitle.value.trim() || ('Unit ' + unit + ' quiz'));
});

quizOwnToggle.addEventListener('click', () => {
    ownQuiz.hidden = !ownQuiz.hidden;
});

ownAdd.addEventListener('click', () => {
    hideError();
    const question = readOwnQuestion();
    if (!question) return;
    ownQuestions.push(question);
    clearOwnForm();
    renderOwnList();
    ownPrompt.focus();
});

ownStart.addEventListener('click', () => {
    createGame(ownQuestions.slice(), quizTitle.value.trim() || 'My quiz');
});

liveBegin.addEventListener('click', () => controlGame('start'));
liveReveal.addEventListener('click', () => controlGame('reveal'));
liveNext.addEventListener('click', () => controlGame('next'));
liveEnd.addEventListener('click', () => controlGame('end'));
liveRestart.addEventListener('click', () => controlGame('reset'));
liveClose.addEventListener('click', closeLive);

assignCreate.addEventListener('click', async () => {
    if (busy) return;
    hideError();
    const title = assignTitle.value.trim();
    if (!title) {
        showError('Give the assignment a title.');
        assignTitle.focus();
        return;
    }
    const lessonIds = pickedLessons();
    if (!lessonIds.length) {
        showError('Pick at least one lesson for the assignment.');
        const details = assignPicker.querySelector('details');
        if (details) details.open = true;
        return;
    }
    const dueAt = dueTimestamp(assignDue.value);
    if (Number.isNaN(dueAt)) {
        showError('That due date is not valid.');
        assignDue.focus();
        return;
    }
    if (!editingId && dueAt && dueAt < Date.now()) {
        showError('Pick a due date from today on.');
        assignDue.focus();
        return;
    }

    busy = true;
    assignCreate.disabled = true;
    try {
        const payload = {
            classId,
            title,
            notes: assignNotes.value.trim(),
            lessonIds,
            dueAt,
        };
        if (editingId) {
            await CLOUD.updateAssignment(Object.assign({ assignmentId: editingId }, payload));
        } else {
            await CLOUD.createAssignment(payload);
        }
        resetAssignForm();
        await loadAssignments();
    } catch (err) {
        showError(err.message || 'Could not give that assignment.');
    } finally {
        busy = false;
        assignCreate.disabled = false;
    }
});

assignCancel.addEventListener('click', () => {
    hideError();
    resetAssignForm();
});

announceSend.addEventListener('click', async () => {
    if (busy) return;
    hideError();
    const text = announceBody.value.trim();
    if (!text) {
        showError('Type a message first.');
        announceBody.focus();
        return;
    }
    busy = true;
    announceSend.disabled = true;
    try {
        await CLOUD.createAnnouncement(classId, text);
        announceBody.value = '';
        announceEmpty.textContent = 'No announcements in this class yet.';
        await loadAnnouncements();
    } catch (err) {
        showError(err.message || 'Could not post that announcement.');
    } finally {
        busy = false;
        announceSend.disabled = false;
    }
});

exportBtn.addEventListener('click', exportCsv);

renderAssignPicker();
fillQuizUnits();
hydrateIcons();
load();
