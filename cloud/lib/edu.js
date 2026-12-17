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
import { randomToken } from './crypto.js';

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
        /* A code lives in classes (and, for older databases, also in
           users.class_code), so both places must be free. */
        const taken = await env.DB.prepare(
            'SELECT id FROM users WHERE class_code = ? UNION SELECT id FROM classes WHERE code = ?'
        ).bind(code, code).first();
        if (!taken) return code;
    }
    throw new Error('Could not make a free class code');
}

/* ---------- Classes ---------- */
const MAX_CLASS_NAME = 40;
const MAX_CLASSES = 20;

function cleanClassName(value) {
    return String(value || '').replace(/\s+/g, ' ').trim().slice(0, MAX_CLASS_NAME);
}

function publicClass(row, students) {
    return {
        id: row.id,
        name: row.name,
        code: row.code,
        teacherId: row.teacher_id,
        createdAt: row.created_at,
        students: students === undefined ? undefined : students,
    };
}

/* Every teacher has at least one class. The first one takes over the old
   single class_code, so students who joined before this change keep
   working without doing anything. */
async function ensureClass(env, user, teacherId) {
    const owner = teacherId || user.id;
    const existing = await env.DB.prepare(
        'SELECT * FROM classes WHERE teacher_id = ? ORDER BY created_at'
    ).bind(owner).first();
    if (existing) {
        /* Students who joined before classes existed have no class_id yet.
           They belong to the teacher's first class. */
        await env.DB.prepare(
            'UPDATE users SET class_id = ? WHERE teacher_id = ? AND class_id IS NULL'
        ).bind(existing.id, owner).run();
        return existing;
    }

    let code = user.class_code || user.classCode || null;
    if (!code) {
        code = await newClassCode(env);
        await env.DB.prepare('UPDATE users SET class_code = ? WHERE id = ?')
            .bind(code, owner).run();
    }
    const id = 'cl_' + randomToken(9);
    await env.DB.prepare(
        'INSERT INTO classes (id, teacher_id, name, code, created_at) VALUES (?, ?, ?, ?, ?)'
    ).bind(id, owner, 'My class', code, Date.now()).run();
    await env.DB.prepare(
        'UPDATE users SET class_id = ? WHERE teacher_id = ? AND class_id IS NULL'
    ).bind(id, owner).run();
    return env.DB.prepare('SELECT * FROM classes WHERE id = ?').bind(id).first();
}

export async function ensureTeacherClasses(env, user) {
    const rows = await env.DB.prepare(
        'SELECT * FROM classes WHERE teacher_id = ? ORDER BY created_at'
    ).bind(user.id).all();
    if ((rows.results || []).length) return rows.results;
    await ensureClass(env, user);
    return (await env.DB.prepare(
        'SELECT * FROM classes WHERE teacher_id = ? ORDER BY created_at'
    ).bind(user.id).all()).results || [];
}

async function classesFor(env, user) {
    const list = await ensureTeacherClasses(env, user);
    const counts = await env.DB.prepare(
        'SELECT class_id, COUNT(*) AS total FROM users WHERE class_id IS NOT NULL GROUP BY class_id'
    ).all();
    const total = {};
    for (const row of counts.results || []) total[row.class_id] = row.total;
    return list.map(row => publicClass(row, total[row.id] || 0));
}

async function teacherClassesRow(env, teacherId, classId) {
    const rows = await ensureTeacherClasses(env, { id: teacherId });
    if (!rows.length) return null;
    if (!classId) return rows[0];
    return rows.find(row => row.id === classId) || null;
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
    const classId = user.class_id || user.classId || null;
    let className = null;
    if (classId) {
        const cls = await env.DB.prepare('SELECT name FROM classes WHERE id = ?')
            .bind(classId).first();
        className = cls ? cls.name : null;
    }
    return {
        role,
        edu: isEdu(user),
        teacherId,
        teacherName: role === 'student' ? await teacherNameFor(env, teacherId) : null,
        classCode: role === 'teacher' ? classCode : null,
        classId,
        className,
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
        `SELECT c.id AS class_id, c.name AS class_name, c.code AS code,
                c.teacher_id AS teacher_id, t.name AS teacher_name
           FROM classes c JOIN users t ON t.id = c.teacher_id
          WHERE c.code = ? AND t.role = 'teacher'`
    ).bind(code).first();
    if (!teacher) {
        return fail(request, 404, 'No class uses that code. Check it and try again.', 'code');
    }

    await env.DB.prepare(
        `UPDATE users SET role = 'student', teacher_id = ?, class_id = ? WHERE id = ?`
    ).bind(teacher.teacher_id, teacher.class_id, user.id).run();
    /* Joining a class means the free access starts now, so store it. */
    const state = applyEdu(await loadProgress(env, user.id), { role: 'student' });
    await saveProgress(env, user.id, state);

    return reply(request, {
        ok: true,
        role: 'student',
        edu: true,
        teacherId: teacher.teacher_id,
        teacherName: teacher.teacher_name,
        classId: teacher.class_id,
        className: teacher.class_name,
        classCode: teacher.code,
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
    const classId = url.searchParams.get('classId') || '';
    const classes = isTeacherRole(user) ? await classesFor(env, user) : [];
    const chosen = classId ? classes.find(row => row.id === classId) || null : classes[0] || null;

    const rows = await env.DB.prepare(
        `SELECT u.id AS id, u.name AS name, u.email AS email, u.role AS role,
                u.teacher_id AS teacher_id, u.class_id AS class_id, u.created_at AS created_at,
                t.name AS teacher_name, t.class_code AS class_code,
                p.data AS progress, p.updated_at AS updated_at,
                pp.data AS planner, pp.updated_at AS planner_updated_at
           FROM users u
           LEFT JOIN users t ON t.id = u.teacher_id
           LEFT JOIN progress p ON p.user_id = u.id
           LEFT JOIN planner_progress pp ON pp.user_id = u.id
          WHERE u.role = 'student'
          ORDER BY u.created_at`
    ).all();

    const students = [];
    for (const row of rows.results || []) {
        if (teacherOnly && row.teacher_id !== user.id) continue;
        if (wanted && row.teacher_id !== wanted) continue;
        if (chosen && row.class_id !== chosen.id) continue;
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
        let plannerSessions = 0, plannerTests = 0, plannerSubjects = 0, plannerUpdatedAt = 0;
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
        students.push({
            id: row.id,
            name: row.name,
            email: row.email,
            teacherId: row.teacher_id || null,
            teacherName: row.teacher_name || null,
            classCode: row.class_code || null,
            classId: row.class_id || null,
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
            plannerSessions,
            plannerTests,
            plannerSubjects,
            plannerUpdatedAt: plannerUpdatedAt || null,
        });
    }

    return reply(request, {
        ok: true,
        teacher: { id: user.id, name: user.name, email: user.email },
        admin,
        classCode: chosen ? chosen.code : (user.classCode || user.class_code || null),
        classId: chosen ? chosen.id : null,
        className: chosen ? chosen.name : null,
        classes,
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

    const body = await readJson(request);
    const value = body.value || {};
    const row = await teacherClassesRow(env, who.user.id, String(value.classId || ''));
    if (!row) return fail(request, 404, 'That class does not exist.');

    const code = await newClassCode(env);
    await env.DB.prepare('UPDATE classes SET code = ? WHERE id = ?')
        .bind(code, row.id).run();
    const first = await env.DB.prepare(
        'SELECT id FROM classes WHERE teacher_id = ? ORDER BY created_at'
    ).bind(who.user.id).first();
    if (first && first.id === row.id) {
        await env.DB.prepare('UPDATE users SET class_code = ? WHERE id = ?')
            .bind(code, who.user.id).run();
    }
    return reply(request, { ok: true, classId: row.id, classCode: code });
}

/* ---------- The teacher's classes ---------- */
export async function handleTeacherClasses(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;
    const admin = isAdminEmail(env, who.user.email);
    const list = isTeacherRole(who.user) ? await classesFor(env, who.user) : [];
    return reply(request, { ok: true, admin, classes: list });
}

export async function handleClassCreate(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;
    if (!isTeacherRole(who.user)) {
        return fail(request, 403, 'Only a teacher account has classes.');
    }

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const name = cleanClassName(body.value && body.value.name);
    if (!name) return fail(request, 400, 'Give the class a name.', 'name');

    const count = await env.DB.prepare(
        'SELECT COUNT(*) AS total FROM classes WHERE teacher_id = ?'
    ).bind(who.user.id).first();
    if ((count && count.total) >= MAX_CLASSES) {
        return fail(request, 400, 'You have the most classes an account can hold.');
    }

    const code = await newClassCode(env);
    const id = 'cl_' + randomToken(9);
    await env.DB.prepare(
        'INSERT INTO classes (id, teacher_id, name, code, created_at) VALUES (?, ?, ?, ?, ?)'
    ).bind(id, who.user.id, name, code, Date.now()).run();

    const row = await env.DB.prepare('SELECT * FROM classes WHERE id = ?').bind(id).first();
    return reply(request, { ok: true, class: publicClass(row, 0) });
}

export async function handleClassRename(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;

    const body = await readJson(request);
    const value = body.value || {};
    const name = cleanClassName(value.name);
    if (!name) return fail(request, 400, 'Give the class a name.', 'name');

    const row = await teacherClassesRow(env, who.user.id, String(value.classId || ''));
    if (!row) return fail(request, 404, 'That class does not exist.');

    await env.DB.prepare('UPDATE classes SET name = ? WHERE id = ?')
        .bind(name, row.id).run();
    return reply(request, { ok: true, class: publicClass(Object.assign({}, row, { name })) });
}

/* Move one student into another class of the same teacher. */
export async function handleClassMove(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;

    const body = await readJson(request);
    const value = body.value || {};
    const studentId = String(value.studentId || '').trim();
    const row = await teacherClassesRow(env, who.user.id, String(value.classId || ''));
    if (!row) return fail(request, 404, 'That class does not exist.');
    if (!studentId) return fail(request, 400, 'Which student?');

    const student = await env.DB.prepare(
        'SELECT id, role, teacher_id FROM users WHERE id = ?'
    ).bind(studentId).first();
    if (!student || student.role !== 'student') {
        return fail(request, 404, 'That student does not exist.');
    }
    if (student.teacher_id !== who.user.id) {
        return fail(request, 403, 'That student belongs to another teacher.');
    }

    await env.DB.prepare('UPDATE users SET class_id = ? WHERE id = ?')
        .bind(row.id, studentId).run();
    return reply(request, { ok: true, studentId, classId: row.id });
}

/* ---------- A class leaderboard ---------- */
export async function handleClassLeaderboard(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;

    const url = new URL(request.url);
    const row = await teacherClassesRow(env, who.user.id, url.searchParams.get('classId') || '');
    if (!row) return reply(request, { ok: true, leaderboard: [], className: null });

    const rows = await env.DB.prepare(
        `SELECT u.id AS id, u.name AS name, p.data AS progress
           FROM users u LEFT JOIN progress p ON p.user_id = u.id
          WHERE u.role = 'student' AND u.class_id = ?`
    ).bind(row.id).all();

    const board = [];
    for (const student of rows.results || []) {
        let state = {};
        if (student.progress) {
            try { state = JSON.parse(student.progress) || {}; } catch { state = {}; }
        }
        const scores = (state.scores && typeof state.scores === 'object') ? state.scores : {};
        const ids = Object.keys(scores);
        const accuracy = ids.length
            ? Math.round(ids.reduce((sum, id) => sum + (Number(scores[id] && scores[id].acc) || 0), 0) / ids.length)
            : null;
        const completed = Array.isArray((state.completed || {}).python) ? state.completed.python : [];
        board.push({
            id: student.id,
            name: student.name,
            xp: Math.max(0, Math.floor(Number(state.xp) || 0)),
            lessons: completed.length,
            accuracy,
            streak: Math.max(0, Math.floor(Number(state.streak) || 0)),
        });
    }

    board.sort((a, b) => b.xp - a.xp || b.lessons - a.lessons || a.name.localeCompare(b.name));
    board.forEach((entry, index) => { entry.rank = index + 1; });

    return reply(request, {
        ok: true,
        className: row.name,
        classCode: row.code,
        classId: row.id,
        leaderboard: board,
    });
}

/* ---------- Classmates for a student's People tab ---------- */
export async function handleClassmates(request, env) {
    const who = await signedIn(request, env);
    if (who.error) return who.error;
    const user = who.user;
    if (user.role !== 'student' || !user.classId) {
        return reply(request, { ok: true, class: null, teacher: null, classmates: [] });
    }
    const cls = await env.DB.prepare(
        `SELECT c.id AS id, c.name AS name, c.teacher_id AS teacher_id, t.name AS teacher_name
           FROM classes c JOIN users t ON t.id = c.teacher_id WHERE c.id = ?`
    ).bind(user.classId).first();
    const rows = await env.DB.prepare(
        `SELECT id, name FROM users
          WHERE role = 'student' AND class_id = ? AND id <> ?
          ORDER BY name COLLATE NOCASE`
    ).bind(user.classId, user.id).all();
    return reply(request, {
        ok: true,
        class: cls ? { id: cls.id, name: cls.name } : null,
        teacher: cls ? { id: cls.teacher_id, name: cls.teacher_name } : null,
        classmates: (rows.results || []).map(row => ({ id: row.id, name: row.name || 'Student' })),
    });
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

    let classId = account.class_id || null;
    if (role === 'student') {
        classId = null;
        if (teacherId) {
            const first = await env.DB.prepare(
                'SELECT id FROM classes WHERE teacher_id = ? ORDER BY created_at'
            ).bind(teacherId).first();
            classId = first ? first.id : null;
        }
    } else if (role === 'teacher') {
        classId = account.class_id || null;
        if (!classId) {
            /* Hand the new class the same code stored on the account, so
               the code the owner sees is the code students can join. */
            await ensureClass(env, { id: account.id, class_code: classCode });
            const first = await env.DB.prepare(
                'SELECT id FROM classes WHERE teacher_id = ? ORDER BY created_at'
            ).bind(userId).first();
            classId = first ? first.id : null;
        }
    } else {
        classId = null;
    }

    await env.DB.prepare(
        `UPDATE users SET role = ?, teacher_id = ?, class_code = ?, class_id = ? WHERE id = ?`
    ).bind(role, teacherId, classCode, classId, userId).run();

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
