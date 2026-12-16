/* Assignments: a teacher gives a class a set of lessons to finish by a
   date; a student sees them on their account page and the server
   works out each student's progress from the lessons they finished.

     GET  /api/teacher/assignments        ?classId=  -> list + progress
     POST /api/teacher/assignments        { classId, title, notes, lessonIds, dueAt }
     POST /api/teacher/assignments/delete { assignmentId }

     GET  /api/assignments                -> the signed-in student's list

   Only the assigned lessons count: a student cannot mark an assignment
   done from the browser, and a save of the progress document cannot
   change the list of lessons in an assignment. */

import { reply, fail, readJson } from './http.js';
import { currentSession } from './session.js';
import { loadProgress } from './progress.js';
import { isTeacherRole } from './edu.js';
import { isAdminEmail } from './admin.js';
import { randomToken } from './crypto.js';

const LESSON_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const MAX_TITLE = 80;
const MAX_NOTES = 600;
const MAX_LESSONS = 20;
const MAX_ASSIGNMENTS = 200;
const MAX_DUE = 4102444800000;      /* year 2100: keeps junk dates out */

function cleanLine(value, max) {
    return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/* Notes keep their line breaks, so a teacher can write a short list. */
function cleanNotes(value) {
    return String(value || '')
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, MAX_NOTES);
}

function cleanLessonIds(raw) {
    if (!Array.isArray(raw)) return [];
    const list = [];
    for (const value of raw) {
        const id = typeof value === 'string' ? value.trim() : '';
        if (!LESSON_ID.test(id)) continue;
        if (!list.includes(id)) list.push(id);
        if (list.length >= MAX_LESSONS) break;
    }
    return list;
}

function parseIds(text) {
    try {
        const value = JSON.parse(text);
        return Array.isArray(value) ? value.filter(id => typeof id === 'string') : [];
    } catch {
        return [];
    }
}

function publicAssignment(row, extra) {
    return Object.assign({
        id: row.id,
        classId: row.class_id,
        teacherId: row.teacher_id,
        title: row.title,
        notes: row.notes || '',
        lessonIds: parseIds(row.lesson_ids),
        dueAt: row.due_at || 0,
        createdAt: row.created_at,
    }, extra || {});
}

async function signedIn(request, env) {
    const session = await currentSession(request, env);
    if (!session) return { error: fail(request, 401, 'Please sign in.') };
    return { user: session.user };
}

async function signedInTeacher(request, env) {
    const who = await signedIn(request, env);
    if (who.error) return who;
    if (!isTeacherRole(who.user) && !isAdminEmail(env, who.user.email)) {
        return { error: fail(request, 403, 'This page is for teachers.') };
    }
    return who;
}

/* The class the request is about. A teacher can only pick one of their
   own classes; the owner can look at any class. */
async function classFor(env, user, classId) {
    if (isTeacherRole(user)) {
        const rows = await env.DB.prepare(
            'SELECT * FROM classes WHERE teacher_id = ? ORDER BY created_at'
        ).bind(user.id).all();
        const list = rows.results || [];
        if (!list.length) return null;
        if (!classId) return list[0];
        return list.find(row => row.id === classId) || null;
    }
    if (classId) {
        return env.DB.prepare('SELECT * FROM classes WHERE id = ?').bind(classId).first();
    }
    return env.DB.prepare('SELECT * FROM classes ORDER BY created_at').first();
}

function completedIds(state) {
    return Array.isArray((state.completed || {}).python) ? state.completed.python : [];
}

/* ---------- The teacher's list, with every student's progress ---------- */
export async function handleTeacherAssignments(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;

    const url = new URL(request.url);
    const chosen = await classFor(env, who.user, url.searchParams.get('classId') || '');
    if (!chosen) return reply(request, { ok: true, classId: null, assignments: [] });

    const assignmentRows = await env.DB.prepare(
        'SELECT * FROM assignments WHERE class_id = ? ORDER BY created_at DESC LIMIT 100'
    ).bind(chosen.id).all();

    const studentRows = await env.DB.prepare(
        `SELECT u.id AS id, u.name AS name, p.data AS progress
           FROM users u LEFT JOIN progress p ON p.user_id = u.id
          WHERE u.role = 'student' AND u.class_id = ?
          ORDER BY u.name COLLATE NOCASE`
    ).bind(chosen.id).all();

    const students = (studentRows.results || []).map(row => {
        let state = {};
        if (row.progress) {
            try { state = JSON.parse(row.progress) || {}; } catch { state = {}; }
        }
        return { id: row.id, name: row.name || 'Student', completed: completedIds(state) };
    });

    const assignments = (assignmentRows.results || []).map(row => {
        const item = publicAssignment(row);
        let doneCount = 0;
        const progress = students.map(student => {
            const done = item.lessonIds.filter(id => student.completed.includes(id));
            const complete = item.lessonIds.length > 0 && done.length >= item.lessonIds.length;
            if (complete) doneCount++;
            return {
                id: student.id,
                name: student.name,
                done: done.length,
                total: item.lessonIds.length,
                complete,
            };
        });
        return Object.assign(item, {
            studentCount: students.length,
            doneCount,
            students: progress,
        });
    });

    return reply(request, {
        ok: true,
        classId: chosen.id,
        className: chosen.name,
        assignments,
    });
}

/* ---------- A teacher gives an assignment ---------- */
export async function handleAssignmentCreate(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const value = body.value || {};
    const title = cleanLine(value.title, MAX_TITLE);
    if (!title) return fail(request, 400, 'Give the assignment a title.', 'title');

    const lessonIds = cleanLessonIds(value.lessonIds);
    if (!lessonIds.length) {
        return fail(request, 400, 'Pick at least one lesson for the assignment.', 'lessons');
    }

    const notes = cleanNotes(value.notes);
    const dueAt = Math.floor(Number(value.dueAt) || 0);
    if (!Number.isFinite(dueAt) || dueAt < 0 || dueAt > MAX_DUE) {
        return fail(request, 400, 'That due date is not valid.', 'dueAt');
    }

    const classId = String(value.classId || '').trim();
    const chosen = await classFor(env, who.user, classId);
    if (!chosen) return fail(request, 404, 'That class does not exist.');

    const count = await env.DB.prepare(
        'SELECT COUNT(*) AS total FROM assignments WHERE class_id = ?'
    ).bind(chosen.id).first();
    if ((count && count.total) >= MAX_ASSIGNMENTS) {
        return fail(request, 400, 'This class has the most assignments it can hold. Delete an old one first.');
    }

    const row = {
        id: 'as_' + randomToken(9),
        teacher_id: who.user.id,
        class_id: chosen.id,
        title,
        notes,
        lesson_ids: JSON.stringify(lessonIds),
        due_at: dueAt,
        created_at: Date.now(),
    };
    await env.DB.prepare(
        `INSERT INTO assignments (id, teacher_id, class_id, title, notes, lesson_ids, due_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(row.id, row.teacher_id, row.class_id, row.title, row.notes,
        row.lesson_ids, row.due_at, row.created_at).run();

    return reply(request, {
        ok: true,
        classId: chosen.id,
        assignment: publicAssignment(row),
    });
}

/* ---------- A teacher deletes an assignment ---------- */
export async function handleAssignmentDelete(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;

    const body = await readJson(request);
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');
    const id = String((body.value && body.value.assignmentId) || '').trim();
    if (!id) return fail(request, 400, 'Which assignment?');

    const row = await env.DB.prepare('SELECT * FROM assignments WHERE id = ?')
        .bind(id).first();
    if (!row) return fail(request, 404, 'That assignment does not exist.');
    if (row.teacher_id !== who.user.id && !isAdminEmail(env, who.user.email)) {
        return fail(request, 403, 'That assignment belongs to another teacher.');
    }

    await env.DB.prepare('DELETE FROM assignments WHERE id = ?').bind(row.id).run();
    return reply(request, { ok: true, assignmentId: row.id });
}

/* ---------- A student's own list ---------- */
export async function handleMyAssignments(request, env) {
    const who = await signedIn(request, env);
    if (who.error) return who.error;
    const user = who.user;

    if (user.role !== 'student' || !user.classId) {
        return reply(request, { ok: true, assignments: [] });
    }

    const rows = await env.DB.prepare(
        `SELECT a.*, t.name AS teacher_name
           FROM assignments a LEFT JOIN users t ON t.id = a.teacher_id
          WHERE a.class_id = ?
          ORDER BY a.created_at DESC LIMIT 100`
    ).bind(user.classId).all();

    const state = await loadProgress(env, user.id);
    const completed = completedIds(state);

    const assignments = (rows.results || []).map(row => {
        const ids = parseIds(row.lesson_ids);
        const doneIds = ids.filter(id => completed.includes(id));
        return publicAssignment(row, {
            teacherName: row.teacher_name || null,
            total: ids.length,
            doneCount: doneIds.length,
            done: ids.length > 0 && doneIds.length >= ids.length,
            doneIds,
        });
    });

    return reply(request, { ok: true, assignments });
}
