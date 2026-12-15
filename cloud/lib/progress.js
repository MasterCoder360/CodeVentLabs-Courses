/* Progress documents.

   The client sends the same object it keeps in localStorage, minus the
   user. Everything is clamped and whitelisted here so a crafted request
   cannot store junk.

   Two fields are not the browser's to set:

   - paid: granted by the owner (or by EDU mode) only.
   - unlocked: the lessons a teacher opened early for one student.

   loadProgress reads both back with { trusted: true }; sanitizeState
   without that flag always returns them empty. */

export const COURSE_IDS = ['python', 'webdev', 'robotics', 'scratch', 'ai'];

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LESSONS = 500;
const DAILY_GOAL = 30;

function clampInt(value, min, max, fallback) {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function cleanIds(raw) {
    const ids = Array.isArray(raw) ? raw : [];
    const unique = [];
    for (const id of ids) {
        if (typeof id !== 'string' || !ID_PATTERN.test(id)) continue;
        if (!unique.includes(id)) unique.push(id);
        if (unique.length >= MAX_LESSONS) break;
    }
    return unique;
}

/* { lessonId: { acc, at } } — the best accuracy the student reached in
   that lesson, and when. Written by the lesson player. */
export function sanitizeScores(raw) {
    const source = (raw && typeof raw === 'object') ? raw : {};
    const scores = {};
    let count = 0;
    for (const id of Object.keys(source)) {
        if (!ID_PATTERN.test(id)) continue;
        if (++count > MAX_LESSONS) break;
        const entry = source[id];
        const acc = entry && typeof entry === 'object'
            ? Math.round(Number(entry.acc))
            : Math.round(Number(entry));
        if (!Number.isFinite(acc)) continue;
        scores[id] = {
            acc: Math.min(100, Math.max(0, acc)),
            at: clampInt(entry && typeof entry === 'object' ? entry.at : 0, 0, 4102444800000, 0),
        };
    }
    return scores;
}

/* { date: 'YYYY-MM-DD', xp, done, streak } — today's daily goal and the
   goal streak (days in a row the goal was met). The date is checked, not
   trusted to be today: the page starts a fresh ring when the local date
   moves on. A missing or junk record becomes empty. */
export function sanitizeDaily(raw) {
    const source = (raw && typeof raw === 'object') ? raw : {};
    const date = typeof source.date === 'string' && DATE_PATTERN.test(source.date)
        ? source.date : '';
    if (!date) return { date: '', xp: 0, done: false, streak: 0 };
    const xp = clampInt(source.xp, 0, 100000, 0);
    return {
        date,
        xp,
        done: source.done === true || xp >= DAILY_GOAL,
        streak: clampInt(source.streak, 0, 10000, 0),
    };
}

export function sanitizeState(raw, options) {
    const source = (raw && typeof raw === 'object') ? raw : {};
    const trusted = !!(options && options.trusted);
    const state = {
        course: COURSE_IDS.includes(source.course) ? source.course : 'python',
        xp: clampInt(source.xp, 0, 1000000, 0),
        gems: clampInt(source.gems, 0, 1000000, 500),
        hearts: clampInt(source.hearts, 0, 5, 5),
        /* When the countdown to the next heart started (ms), and when an
           admin last changed this account's points (ms). Both are 0 when
           unset; the year-2100 ceiling just keeps junk out. */
        heartsAt: clampInt(source.heartsAt, 0, 4102444800000, 0),
        adminAt: clampInt(source.adminAt, 0, 4102444800000, 0),
        /* Paid access is granted by the owner from the admin page only (or
           automatically in EDU mode). The server keeps its own copy on
           every client save, so a crafted request cannot unlock the paid
           units. */
        paid: trusted && source.paid === true,
        paidAt: trusted ? clampInt(source.paidAt, 0, 4102444800000, 0) : 0,
        /* Lessons a teacher opened before their turn. Same rule: only the
           teacher (or the owner) writes this. */
        unlocked: trusted ? cleanIds(source.unlocked) : [],
        scores: sanitizeScores(source.scores),
        streak: clampInt(source.streak, 0, 10000, 0),
        lastActive: typeof source.lastActive === 'string' && source.lastActive.length <= 40
            ? source.lastActive : null,
        daily: sanitizeDaily(source.daily),
        completed: {},
    };

    const completed = (source.completed && typeof source.completed === 'object') ? source.completed : {};
    let courses = 0;
    for (const courseId of Object.keys(completed)) {
        if (!COURSE_IDS.includes(courseId)) continue;
        if (++courses > 20) break;
        const unique = cleanIds(completed[courseId]);
        if (unique.length) state.completed[courseId] = unique;
    }
    return state;
}

export async function loadProgress(env, userId) {
    const row = await env.DB.prepare('SELECT data FROM progress WHERE user_id = ?')
        .bind(userId).first();
    if (!row) return sanitizeState(null, { trusted: true });
    let parsed = null;
    try { parsed = JSON.parse(row.data); } catch { parsed = null; }
    return sanitizeState(parsed, { trusted: true });
}

export async function saveProgress(env, userId, state) {
    const now = Date.now();
    await env.DB.prepare(
        `INSERT INTO progress (user_id, data, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
    ).bind(userId, JSON.stringify(state), now).run();
    return now;
}
