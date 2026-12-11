/* EDU mode: teachers, classes and early unlocks.

   One owner decision (admin.html) gives an account one of three roles:

     learner  the normal course with hearts and the paywall
     student  a kid in a class: no heart limit, every unit free,
              lessons a teacher opened early
     teacher  staff: the same free access, plus a class code and a
              dashboard of their own students

   A kid joins a class by typing the teacher's code:

     POST /api/edu/join          { code }            -> role = student

   A teacher then sees progress and accuracy, and opens single lessons
   ahead of the order:

     GET  /api/teacher/overview                      -> students
     POST /api/teacher/unlock    { studentId, lessonId, locked }
     POST /api/teacher/code                          -> a fresh class code

   The owner does the assigning:

     POST /api/admin/role        { userId, role, teacherId }

   Access is decided here, never in the browser: a save from a student
   device cannot take the free access away, and a save from any device
   cannot add an early unlock. */

import { reply, fail, readJson } from './http.js';
import { currentSession } from './session.js';
import { loadProgress, saveProgress } from './progress.js';
import { isAdminEmail } from './admin.js';

export const ROLES = ['learner', 'student', 'teacher'];

/* No I, O, 0 or 1: a code that is hard to misread off a whiteboard. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const LESSON_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

export function roleOf(user) {
    const role = user && user.role;
    return ROLES.includes(role) ? role : 'learner';
}

export function isEdu(user) {
    const role = roleOf(user);
    return role === 'student' || role === 'teacher';
}

export function isTeacherRole(user) {
    return roleOf(user) === 'teacher';
}

export function isStudentRole(user) {
    return roleOf(user) === 'student';
}

/* EDU accounts get the whole course and never run out of hearts.
   Paid access is switched on here so the course page needs no extra
   path: it already knows what paid means. */
export function applyEdu(state, user) {
    if (!isEdu(user)) return state;
    state.paid = true;
    if (!state.paidAt) state.paidAt = Date.now();
    state.hearts = 5;
    state.heartsAt = 0;
    return state;
}

export async function effectiveState(env, user) {
    return applyEdu(await loadProgress(env, user.id), user);
}

async function newClassCode(env) {
    for (let attempt = 0; attempt < 12; attempt++) {
        let code = '';
        for (const byte of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) {
            code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
        }
        const taken = await env.DB.prepare('SELECT id FROM users WHERE class_code = ?')
            .bind(code).first();
        if (!taken) return code;
    }
    throw new Error('Could not make a free class code');
}

export async function teacherNameFor(env, teacherId) {
    if (!teacherId) return null;
    const row = await env.DB.prepare('SELECT name FROM users WHERE id = ?')
        .bind(teacherId).first();
    return row ? row.name : null;
}

/* What the page needs to know about an account's role. */
export async function roleInfo(env, user) {
    const role = roleOf(user);
    /* Called with a database row (teacher_id) and with a public user
       object (teacherId); both shapes are fine. */
    const teacherId = user.teacher_id || user.teacherId || null;
    const classCode = user.class_code || user.classCode || null;
    return {
        role,
        edu: isEdu(user),
        teacherId,
        teacherName: role === 'student' ? await teacherNameFor(env, teacherId) : null,
        classCode: role === 'teacher' ? classCode : null,
    };
}

async function signedIn(request, env) {
    const session = await currentSession(request, env);
    if (!session) return { error: fail(request, 401, 'Please sign in.') };
    return { session, user: session.user };
}

async function signedInTeacher(request, env) {
    const who = await signedIn(request, env);
    if (who.error) return who;
    if (!isTeacherRole(who.user) && !isAdminEmail(env, who.user.email)) {
        return { error: fail(request, 403, 'This page is for teachers.') };
    }
    return who;
}

/* ---------- A student joins a class ---------- */
export async function handleJoinClass(request, env) {
    const who = await signedIn(request, env);
    if (who.error) return who.error;
    const user = who.user;

    if (isAdminEmail(env, user.email)) {
        return fail(request, 400, 'The owner account cannot join a class.');
    }
    if (isTeacherRole(user)) {
        return fail(request, 400, 'Teacher accounts cannot join a class.');
    }

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const code = String((body.value && body.value.code) || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4,10}$/.test(code)) {
        return fail(request, 400, 'Enter the class code your teacher gave you.', 'code');
    }

    const teacher = await env.DB.prepare(
        `SELECT id, name, class_code FROM users WHERE class_code = ? AND role = 'teacher'`
    ).bind(code).first();
    if (!teacher) {
        return fail(request, 404, 'No class uses that code. Check it and try again.', 'code');
    }

    await env.DB.prepare(`UPDATE users SET role = 'student', teacher_id = ? WHERE id = ?`)
        .bind(teacher.id, user.id).run();
    /* Joining a class means the free access starts now, so store it. */
    const state = applyEdu(await loadProgress(env, user.id), { role: 'student' });
    await saveProgress(env, user.id, state);

    return reply(request, {
        ok: true,
        role: 'student',
        edu: true,
        teacherId: teacher.id,
        teacherName: teacher.name,
        classCode: teacher.class_code,
        state,
    });
}

/* ---------- The teacher's dashboard ---------- */
export async function handleTeacherOverview(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;
    const user = who.user;
    const admin = isAdminEmail(env, user.email);
    const teacherOnly = isTeacherRole(user) && !admin;

    const url = new URL(request.url);
    const wanted = admin ? (url.searchParams.get('teacherId') || '') : '';

    const rows = await env.DB.prepare(
        `SELECT u.id AS id, u.name AS name, u.email AS email, u.role AS role,
                u.teacher_id AS teacher_id, u.created_at AS created_at,
                t.name AS teacher_name, t.class_code AS class_code,
                p.data AS progress, p.updated_at AS updated_at
           FROM users u
           LEFT JOIN users t ON t.id = u.teacher_id
           LEFT JOIN progress p ON p.user_id = u.id
          WHERE u.role = 'student'
          ORDER BY u.created_at`
    ).all();

    const students = [];
    for (const row of rows.results || []) {
        if (teacherOnly && row.teacher_id !== user.id) continue;
        if (wanted && row.teacher_id !== wanted) continue;
        let state = null;
        if (row.progress) {
            try { state = JSON.parse(row.progress); } catch { state = null; }
        }
        state = state || {};
        const scores = (state.scores && typeof state.scores === 'object') ? state.scores : {};
        const scoreIds = Object.keys(scores);
        const accuracy = scoreIds.length
            ? Math.round(scoreIds.reduce((sum, id) => sum + (Number(scores[id] && scores[id].acc) || 0), 0) / scoreIds.length)
            : null;
        const completed = Array.isArray((state.completed || {}).python) ? state.completed.python : [];
        students.push({
            id: row.id,
            name: row.name,
            email: row.email,
            teacherId: row.teacher_id || null,
            teacherName: row.teacher_name || null,
            classCode: row.class_code || null,
            createdAt: row.created_at,
            xp: Math.max(0, Math.floor(Number(state.xp) || 0)),
            streak: Math.max(0, Math.floor(Number(state.streak) || 0)),
            lastActive: typeof state.lastActive === 'string' ? state.lastActive : null,
            lessons: completed.length,
            accuracy,
            completed,
            scores,
            unlocked: Array.isArray(state.unlocked) ? state.unlocked : [],
            progressUpdatedAt: row.updated_at || null,
        });
    }

    return reply(request, {
        ok: true,
        teacher: { id: user.id, name: user.name, email: user.email },
        admin,
        classCode: isTeacherRole(user) ? (user.classCode || user.class_code || null) : null,
        students,
    });
}

/* ---------- Open one lesson early ---------- */
export async function handleTeacherUnlock(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;
    const user = who.user;
    const admin = isAdminEmail(env, user.email);

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const value = body.value || {};
    const studentId = String(value.studentId || '').trim();
    const lessonId = String(value.lessonId || '').trim();
    if (!studentId) return fail(request, 400, 'Which student?');
    if (!LESSON_ID.test(lessonId)) return fail(request, 400, 'That lesson id is not valid.');

    const student = await env.DB.prepare(
        `SELECT id, name, role, teacher_id FROM users WHERE id = ?`
    ).bind(studentId).first();
    if (!student || student.role !== 'student') {
        return fail(request, 404, 'That student does not exist.');
    }
    if (!admin && student.teacher_id !== user.id) {
        return fail(request, 403, 'That student belongs to another teacher.');
    }

    const state = await loadProgress(env, studentId);
    const open = value.locked !== true;
    const has = state.unlocked.includes(lessonId);
    if (open && !has) state.unlocked.push(lessonId);
    if (!open && has) state.unlocked = state.unlocked.filter(id => id !== lessonId);
    await saveProgress(env, studentId, state);

    return reply(request, {
        ok: true,
        studentId,
        lessonId,
        unlocked: state.unlocked,
    });
}

/* ---------- A teacher asks for a new class code ---------- */
export async function handleTeacherCode(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;
    if (!isTeacherRole(who.user)) {
        return fail(request, 403, 'Only a teacher account has a class code.');
    }

    const code = await newClassCode(env);
    await env.DB.prepare('UPDATE users SET class_code = ? WHERE id = ?')
        .bind(code, who.user.id).run();
    return reply(request, { ok: true, classCode: code });
}

/* ---------- The owner sets a role ---------- */
function teacherIdOf(value) {
    const id = typeof value === 'string' ? value.trim() : '';
    return id || null;
}

export async function handleAdminRole(request, env) {
    const who = await signedIn(request, env);
    if (who.error) return who.error;
    if (!isAdminEmail(env, who.user.email)) {
        return fail(request, 403, 'This page is only available to the site owner.');
    }

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const value = body.value || {};
    const userId = String(value.userId || '').trim();
    const role = String(value.role || '').trim();
    if (!userId) return fail(request, 400, 'Which account should change?');
    if (!ROLES.includes(role)) return fail(request, 400, 'Pick learner, student or teacher.');

    const account = await env.DB.prepare(
        'SELECT id, email, role, teacher_id, class_code FROM users WHERE id = ?'
    ).bind(userId).first();
    if (!account) return fail(request, 404, 'That account does not exist.');
    if (isAdminEmail(env, account.email)) {
        return fail(request, 400, 'The owner account always keeps full access.');
    }

    let teacherId = null;
    let classCode = account.class_code || null;

    if (role === 'student') {
        teacherId = teacherIdOf(value.teacherId);
        if (teacherId) {
            const teacher = await env.DB.prepare(
                `SELECT id FROM users WHERE id = ? AND role = 'teacher'`
            ).bind(teacherId).first();
            if (!teacher) return fail(request, 400, 'That teacher account does not exist.');
        }
        classCode = null;
    } else if (role === 'teacher') {
        classCode = classCode || await newClassCode(env);
    } else {
        classCode = null;
    }

    await env.DB.prepare(
        `UPDATE users SET role = ?, teacher_id = ?, class_code = ? WHERE id = ?`
    ).bind(role, teacherId, classCode, userId).run();

    /* A student starts with free access at once; a former student keeps
       the lessons they passed but loses the free pass and the early
       unlocks that belonged to the class. */
    const state = await loadProgress(env, userId);
    if (role === 'learner') {
        state.paid = false;
        state.paidAt = 0;
        state.unlocked = [];
    }
    applyEdu(state, { role });
    await saveProgress(env, userId, state);

    return reply(request, {
        ok: true,
        user: {
            id: userId,
            role,
            teacherId,
            classCode: role === 'teacher' ? classCode : null,
            teacherName: role === 'student' ? await teacherNameFor(env, teacherId) : null,
        },
    });
}
