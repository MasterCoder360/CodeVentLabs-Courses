/* Admin routes: the owner's dashboard and database upkeep.

   Two ways in, and nothing leaks without one of them:

   - A signed-in account whose email is listed in ADMIN_EMAILS (which
     defaults to the site owner). This is what admin.html uses, so the
     page needs no secret typed into the browser.
   - An ADMIN_TOKEN secret sent in the X-Admin-Token header, for upkeep
     from a terminal. Without that secret those routes answer 404.

     GET  /api/admin/overview  accounts + totals for the owner's page
     POST /api/admin/grant     give or take one account's hearts, gems or XP
     GET  /api/admin/users     list accounts (no passwords or sessions)
     POST /api/admin/prune     { keep: ["email@example.com", …] }
                               delete every account not in that list
*/

import { reply, fail, readJson } from './http.js';
import { safeEqual } from './crypto.js';
import { currentSession } from './session.js';
import { loadProgress, saveProgress } from './progress.js';

/* The addresses allowed into the admin page. ADMIN_EMAILS can hold a
   comma, space or semicolon separated list; the owner's address is the
   built-in default so the page works before anything is configured. */
const DEFAULT_ADMIN_EMAILS = ['raahilaalam0804@gmail.com'];

export function adminEmails(env) {
    const configured = String((env && env.ADMIN_EMAILS) || '')
        .split(/[\s,;]+/)
        .map(address => address.trim().toLowerCase())
        .filter(Boolean);
    return configured.length ? configured : DEFAULT_ADMIN_EMAILS;
}

export function isAdminEmail(env, email) {
    const candidate = String(email || '').trim().toLowerCase();
    return !!candidate && adminEmails(env).includes(candidate);
}

export async function handleAdminOverview(request, env) {
    const session = await currentSession(request, env);
    if (!session) return fail(request, 401, 'Please sign in.');
    if (!isAdminEmail(env, session.user.email)) {
        return fail(request, 403, 'This page is only available to the site owner.');
    }

    const rows = await env.DB.prepare(
        `SELECT u.id AS id, u.name AS name, u.email AS email,
                u.created_at AS created_at, u.email_verified AS email_verified,
                u.role AS role, u.teacher_id AS teacher_id, u.class_code AS class_code,
                t.name AS teacher_name,
                p.data AS progress, p.updated_at AS updated_at,
                pp.data AS planner, pp.updated_at AS planner_updated_at
           FROM users u
           LEFT JOIN users t ON t.id = u.teacher_id
           LEFT JOIN progress p ON p.user_id = u.id
           LEFT JOIN planner_progress pp ON pp.user_id = u.id
          ORDER BY u.created_at DESC`
    ).all();

    const weekAgo = Date.now() - 7 * 86400000;
    const totals = {
        accounts: 0, verified: 0, learners: 0, paid: 0, lessons: 0,
        xp: 0, gems: 0, hearts: 0, newThisWeek: 0, teachers: 0, students: 0,
        plannerUsers: 0, plannerSessions: 0, plannerTests: 0,
    };
    const users = [];

    for (const row of rows.results || []) {
        let xp = 0, streak = 0, gems = 0, hearts = 5, lessons = 0, lastActive = null;
        let paid = false, paidAt = 0;
        let plannerSessions = 0, plannerTests = 0, plannerSubjects = 0, plannerUpdatedAt = 0;
        if (row.progress) {
            try {
                const state = JSON.parse(row.progress);
                paid = state.paid === true;
                paidAt = Math.max(0, Math.floor(Number(state.paidAt) || 0));
                xp = Math.max(0, Math.floor(Number(state.xp) || 0));
                streak = Math.max(0, Math.floor(Number(state.streak) || 0));
                gems = Math.max(0, Math.floor(Number(state.gems) || 0));
                hearts = Math.min(5, Math.max(0, Math.floor(
                    state.hearts === undefined ? 5 : Number(state.hearts) || 0)));
                lastActive = typeof state.lastActive === 'string' ? state.lastActive : null;
                lessons = Object.values(state.completed || {})
                    .reduce((total, ids) => total + (Array.isArray(ids) ? ids.length : 0), 0);
            } catch { lessons = 0; }
        }
        if (row.planner) {
            try {
                const plan = JSON.parse(row.planner);
                const items = Array.isArray(plan.items) ? plan.items : [];
                plannerSessions = items.filter(item => item && item.kind === 'session').length;
                plannerTests = items.filter(item => item && item.kind === 'test').length;
                plannerSubjects = Array.isArray(plan.subjects) ? plan.subjects.length : 0;
                plannerUpdatedAt = row.planner_updated_at || 0;
            } catch { plannerSessions = 0; plannerTests = 0; plannerSubjects = 0; plannerUpdatedAt = 0; }
        }

        totals.accounts++;
        if (row.role === 'teacher') totals.teachers++;
        if (row.role === 'student') totals.students++;
        if (row.email_verified) totals.verified++;
        if (row.created_at >= weekAgo) totals.newThisWeek++;
        if (lessons) totals.learners++;
        if (paid) totals.paid++;
        totals.lessons += lessons;
        totals.xp += xp;
        totals.gems += gems;
        totals.hearts += hearts;
        if (plannerUpdatedAt) totals.plannerUsers++;
        totals.plannerSessions += plannerSessions;
        totals.plannerTests += plannerTests;

        users.push({
            id: row.id,
            name: row.name,
            email: row.email,
            createdAt: row.created_at,
            emailVerified: !!row.email_verified,
            role: row.role || 'learner',
            teacherId: row.teacher_id || null,
            teacherName: row.teacher_name || null,
            classCode: row.role === 'teacher' ? (row.class_code || null) : null,
            xp,
            streak,
            gems,
            hearts,
            lessons,
            lastActive,
            paid,
            paidAt,
            progressUpdatedAt: row.updated_at || null,
            plannerSessions,
            plannerTests,
            plannerSubjects,
            plannerUpdatedAt: plannerUpdatedAt || null,
        });
    }

    /* Teachers, for the "student of…" picker on each row. */
    const teachers = users
        .filter(user => user.role === 'teacher')
        .map(user => ({ id: user.id, name: user.name, email: user.email, classCode: user.classCode }));

    return reply(request, {
        ok: true,
        admin: session.user.email,
        generatedAt: Date.now(),
        totals,
        teachers,
        users,
    });
}

/* One account, one nudge: hearts, gems and XP move by a delta (positive to
   give, negative to take), or `refill: true` fills the hearts back up. Every
   result is clamped here, and adminAt is stamped so the learner's device
   adopts the new numbers instead of merging its own copy back over them. */
function deltaInt(value) {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) ? n : 0;
}

function clampInt(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

export async function handleAdminGrant(request, env) {
    const session = await currentSession(request, env);
    if (!session) return fail(request, 401, 'Please sign in.');
    if (!isAdminEmail(env, session.user.email)) {
        return fail(request, 403, 'This page is only available to the site owner.');
    }

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const value = body.value || {};
    const userId = typeof value.userId === 'string' ? value.userId.trim() : '';
    if (!userId) return fail(request, 400, 'Which account should change?');

    const account = await env.DB.prepare('SELECT id FROM users WHERE id = ?')
        .bind(userId).first();
    if (!account) return fail(request, 404, 'That account does not exist.');

    /* Read the stored document whole: paid access and a teacher's early
       unlocks belong to the server and must survive a hearts or gem gift. */
    const state = await loadProgress(env, userId);

    const refill = value.refill === true;
    state.hearts = refill
        ? 5
        : clampInt(state.hearts + deltaInt(value.hearts), 0, 5);
    state.gems = clampInt(state.gems + deltaInt(value.gems), 0, 1000000);
    state.xp = clampInt(state.xp + deltaInt(value.xp), 0, 1000000);
    /* Full hearts have no countdown; a part-empty bar keeps its existing
       countdown, or starts one now. */
    state.heartsAt = state.hearts >= 5 ? 0 : (state.heartsAt || Date.now());
    /* Paid access is a switch, not a delta: true grants the paid units,
       false takes the access away again. */
    if (value.paid === true) {
        state.paid = true;
        state.paidAt = state.paidAt || Date.now();
    } else if (value.paid === false) {
        state.paid = false;
        state.paidAt = 0;
    }
    state.adminAt = Date.now();

    await saveProgress(env, userId, state);

    return reply(request, {
        ok: true,
        user: {
            id: userId,
            hearts: state.hearts,
            gems: state.gems,
            xp: state.xp,
            paid: state.paid === true,
            paidAt: state.paidAt || 0,
            adminAt: state.adminAt,
        },
    });
}

function authorised(request, env) {
    if (!env.ADMIN_TOKEN) return false;
    const given = request.headers.get('X-Admin-Token') || '';
    return safeEqual(given, env.ADMIN_TOKEN);
}

export async function handleAdminUsers(request, env) {
    if (!env.ADMIN_TOKEN) return fail(request, 404, 'Not found.');
    if (!authorised(request, env)) return fail(request, 403, 'Forbidden.');

    const rows = await env.DB.prepare(
        `SELECT u.id, u.name, u.email, u.created_at, u.email_verified,
                (SELECT COUNT(*) FROM progress p WHERE p.user_id = u.id) AS has_progress
           FROM users u ORDER BY u.created_at`
    ).all();

    const users = [];
    for (const row of rows.results || []) {
        const progress = await env.DB.prepare('SELECT data FROM progress WHERE user_id = ?')
            .bind(row.id).first();
        let lessons = 0;
        if (progress) {
            try {
                const state = JSON.parse(progress.data);
                lessons = Object.values(state.completed || {})
                    .reduce((total, ids) => total + (Array.isArray(ids) ? ids.length : 0), 0);
            } catch { lessons = 0; }
        }
        users.push({
            id: row.id,
            name: row.name,
            email: row.email,
            createdAt: row.created_at,
            emailVerified: !!row.email_verified,
            lessons,
        });
    }
    return reply(request, { ok: true, count: users.length, users });
}

export async function handleAdminPrune(request, env) {
    if (!env.ADMIN_TOKEN) return fail(request, 404, 'Not found.');
    if (!authorised(request, env)) return fail(request, 403, 'Forbidden.');

    const body = await readJson(request);
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');
    const keepRaw = Array.isArray(body.value.keep) ? body.value.keep : null;
    if (!keepRaw) return fail(request, 400, 'Send { "keep": [ "email@example.com" ] }.');

    const keep = new Set(keepRaw.map(e => String(e || '').trim().toLowerCase()).filter(Boolean));

    const rows = await env.DB.prepare('SELECT id, email FROM users').all();
    const removed = [];
    const kept = [];
    for (const row of rows.results || []) {
        if (keep.has(String(row.email).toLowerCase())) {
            kept.push(row.email);
            continue;
        }
        const id = row.id;
        await env.DB.batch([
            env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
            env.DB.prepare('DELETE FROM progress WHERE user_id = ?').bind(id),
            env.DB.prepare('DELETE FROM planner_progress WHERE user_id = ?').bind(id),
            env.DB.prepare('DELETE FROM email_tokens WHERE user_id = ?').bind(id),
            env.DB.prepare('DELETE FROM identities WHERE user_id = ?').bind(id),
            env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id),
        ]);
        removed.push(row.email);
    }

    const missing = [...keep].filter(email => !kept.map(k => k.toLowerCase()).includes(email));
    return reply(request, { ok: true, kept, removed, missing });
}
