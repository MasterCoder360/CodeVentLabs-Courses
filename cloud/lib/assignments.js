/* Assignments: a teacher gives a class a set of lessons to finish by a
   date; a student sees them on their account page and the server
   works out each student's progress from the lessons they finished.
   When a student finishes, they can add a short note and a link for
   the teacher, which the teacher sees with that student's progress.

     GET  /api/teacher/assignments        ?classId=  -> list + progress
     POST /api/teacher/assignments        { classId, title, notes, lessonIds, dueAt }
     POST /api/teacher/assignments/update { assignmentId, title, notes, lessonIds, dueAt }
     POST /api/teacher/assignments/delete { assignmentId }

     GET  /api/assignments                -> the signed-in student's list
     POST /api/assignments/note           { assignmentId, note, link }

   Only the assigned lessons count: a student cannot mark an assignment
   done from the browser, and a save of the progress document cannot
   change the list of lessons in an assignment. A note is only kept
   when the server sees that the student finished every lesson. */

import { reply, fail, readJson } from './http.js';
import { currentSession } from './session.js';
import { loadProgress } from './progress.js';
import { isTeacherRole } from './edu.js';
import { isAdminEmail } from './admin.js';
import { randomToken } from './crypto.js';

const LESSON_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const MAX_TITLE = 80;
const MAX_NOTES = 600;
const MAX_NOTE = 300;
const MAX_LINK = 400;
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

/* A student's link must be a web address: http:// or https://. A bare
   domain like example.com gets https:// in front. Anything else (such
   as javascript:) is refused with null. */
function cleanLink(value) {
    let text = String(value || '').trim().slice(0, MAX_LINK);
    if (!text) return '';
    if (/\s/.test(text)) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = 'https://' + text;
    let url;
    try { url = new URL(text); } catch { return null; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname || !url.hostname.includes('.')) return null;
    if (url.href.length > MAX_LINK) return null;
    return url.href;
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

/* The fields a teacher fills in, checked once for create and update. */
function readAssignmentFields(value) {
    const title = cleanLine(value.title, MAX_TITLE);
    if (!title) return { error: 'Give the assignment a title.', field: 'title' };

    const lessonIds = cleanLessonIds(value.lessonIds);
    if (!lessonIds.length) {
        return { error: 'Pick at least one lesson for the assignment.', field: 'lessons' };
    }

    const notes = cleanNotes(value.notes);
    const dueAt = Math.floor(Number(value.dueAt) || 0);
    if (!Number.isFinite(dueAt) || dueAt < 0 || dueAt > MAX_DUE) {
        return { error: 'That due date is not valid.', field: 'dueAt' };
    }
    return { title, notes, lessonIds, dueAt };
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
export async function classFor(env, user, classId) {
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

function isComplete(lessonIds, completed) {
    return lessonIds.length > 0 && lessonIds.every(id => completed.includes(id));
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

    const noteRows = await env.DB.prepare(
        `SELECT n.assignment_id AS assignment_id, n.student_id AS student_id,
                n.note AS note, n.link AS link, n.updated_at AS updated_at
           FROM assignment_notes n JOIN assignments a ON a.id = n.assignment_id
          WHERE a.class_id = ?`
    ).bind(chosen.id).all();
    const notesByAssignment = new Map();
    for (const row of noteRows.results || []) {
        if (!notesByAssignment.has(row.assignment_id)) {
            notesByAssignment.set(row.assignment_id, new Map());
        }
        notesByAssignment.get(row.assignment_id).set(row.student_id, row);
    }

    const students = (studentRows.results || []).map(row => {
        let state = {};
        if (row.progress) {
            try { state = JSON.parse(row.progress) || {}; } catch { state = {}; }
        }
        return { id: row.id, name: row.name || 'Student', completed: completedIds(state) };
    });

    const assignments = (assignmentRows.results || []).map(row => {
        const item = publicAssignment(row);
        const notes = notesByAssignment.get(row.id) || new Map();
        let doneCount = 0;
        const progress = students.map(student => {
            const done = item.lessonIds.filter(id => student.completed.includes(id));
            const complete = isComplete(item.lessonIds, student.completed);
            if (complete) doneCount++;
            const saved = complete ? notes.get(student.id) : null;
            return {
                id: student.id,
                name: student.name,
                done: done.length,
                total: item.lessonIds.length,
                complete,
                note: saved ? saved.note : '',
                link: saved ? saved.link : '',
                noteAt: saved ? saved.updated_at : 0,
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
    const fields = readAssignmentFields(value);
    if (fields.error) return fail(request, 400, fields.error, fields.field);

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
        title: fields.title,
        notes: fields.notes,
        lesson_ids: JSON.stringify(fields.lessonIds),
        due_at: fields.dueAt,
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

/* ---------- A teacher changes an assignment ---------- */
export async function handleAssignmentUpdate(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const value = body.value || {};
    const id = String(value.assignmentId || '').trim();
    if (!id) return fail(request, 400, 'Which assignment?');

    const row = await env.DB.prepare('SELECT * FROM assignments WHERE id = ?')
        .bind(id).first();
    if (!row) return fail(request, 404, 'That assignment does not exist.');
    if (row.teacher_id !== who.user.id && !isAdminEmail(env, who.user.email)) {
        return fail(request, 403, 'That assignment belongs to another teacher.');
    }

    const fields = readAssignmentFields(value);
    if (fields.error) return fail(request, 400, fields.error, fields.field);

    const updated = {
        id: row.id,
        teacher_id: row.teacher_id,
        class_id: row.class_id,
        title: fields.title,
        notes: fields.notes,
        lesson_ids: JSON.stringify(fields.lessonIds),
        due_at: fields.dueAt,
        created_at: row.created_at,
    };
    await env.DB.prepare(
        `UPDATE assignments
            SET title = ?, notes = ?, lesson_ids = ?, due_at = ?
          WHERE id = ?`
    ).bind(updated.title, updated.notes, updated.lesson_ids, updated.due_at, updated.id).run();

    return reply(request, {
        ok: true,
        classId: updated.class_id,
        assignment: publicAssignment(updated),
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

    await env.DB.batch([
        env.DB.prepare('DELETE FROM assignment_notes WHERE assignment_id = ?').bind(row.id),
        env.DB.prepare('DELETE FROM assignments WHERE id = ?').bind(row.id),
    ]);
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

    const noteRows = await env.DB.prepare(
        'SELECT assignment_id, note, link, updated_at FROM assignment_notes WHERE student_id = ?'
    ).bind(user.id).all();
    const notes = new Map();
    for (const row of noteRows.results || []) notes.set(row.assignment_id, row);

    const state = await loadProgress(env, user.id);
    const completed = completedIds(state);

    const assignments = (rows.results || []).map(row => {
        const ids = parseIds(row.lesson_ids);
        const doneIds = ids.filter(id => completed.includes(id));
        const done = isComplete(ids, completed);
        const saved = done ? notes.get(row.id) : null;
        return publicAssignment(row, {
            teacherName: row.teacher_name || null,
            total: ids.length,
            doneCount: doneIds.length,
            done,
            doneIds,
            note: saved ? saved.note : '',
            link: saved ? saved.link : '',
            noteAt: saved ? saved.updated_at : 0,
        });
    });

    return reply(request, { ok: true, assignments });
}

/* ---------- A student adds a note or link after finishing ---------- */
export async function handleAssignmentNote(request, env) {
    const who = await signedIn(request, env);
    if (who.error) return who.error;
    const user = who.user;

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const value = body.value || {};
    const id = String(value.assignmentId || '').trim();
    if (!id) return fail(request, 400, 'Which assignment?');

    const row = await env.DB.prepare('SELECT * FROM assignments WHERE id = ?')
        .bind(id).first();
    if (!row) return fail(request, 404, 'That assignment does not exist.');
    if (user.role !== 'student' || !user.classId || row.class_id !== user.classId) {
        return fail(request, 403, 'That assignment is not for your class.');
    }

    const state = await loadProgress(env, user.id);
    if (!isComplete(parseIds(row.lesson_ids), completedIds(state))) {
        return fail(request, 400, 'Finish all the lessons in the assignment first.');
    }

    const note = cleanLine(value.note, MAX_NOTE);
    const link = cleanLink(value.link);
    if (link === null) {
        return fail(request, 400, 'That link does not look right. Use a web address like https://example.com.', 'link');
    }

    if (!note && !link) {
        await env.DB.prepare(
            'DELETE FROM assignment_notes WHERE assignment_id = ? AND student_id = ?'
        ).bind(row.id, user.id).run();
        return reply(request, { ok: true, assignmentId: row.id, note: '', link: '', updatedAt: 0 });
    }

    const now = Date.now();
    await env.DB.prepare(
        `INSERT INTO assignment_notes (assignment_id, student_id, note, link, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (assignment_id, student_id) DO UPDATE SET
           note = excluded.note, link = excluded.link, updated_at = excluded.updated_at`
    ).bind(row.id, user.id, note, link, now).run();

    return reply(request, {
        ok: true,
        assignmentId: row.id,
        note,
        link,
        updatedAt: now,
    });
}
