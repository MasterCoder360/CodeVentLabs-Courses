/* Assignments: a teacher gives a class either lessons from Courses or a
   planner task checklist, with a due date. Students see them on the
   classroom page.

   Classwork is done when the student finishes every lesson on Courses
   OR marks the classwork done inside the classroom. A planner task is
   done when the student ticks every task in the checklist inside the
   classroom. The teacher sees each student's progress, where it was
   done, and the student's note and link.

     GET  /api/teacher/assignments        ?classId=  -> list + progress
     POST /api/teacher/assignments        { classId, title, notes, lessonIds, tasks, kind, dueAt }
     POST /api/teacher/assignments/update { assignmentId, title, notes, lessonIds, tasks, kind, dueAt }
     POST /api/teacher/assignments/delete { assignmentId }

     GET  /api/assignments                -> the signed-in student's list
     POST /api/assignments/complete       { assignmentId, done, taskIndex }
     POST /api/assignments/note           { assignmentId, note, link }

   Only the assigned lessons count on Courses: a save of the progress
   document cannot change the list of lessons in an assignment. The
   classroom completion rows live in assignment_done and are written
   only by these routes. A note is kept only when the server sees that
   the student finished the assignment. */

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
const MAX_TASKS = 20;
const MAX_TASK_LEN = 120;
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

/* Planner tasks: one short line per task, in the order given. */
function cleanTasks(raw) {
    if (!Array.isArray(raw)) return [];
    const list = [];
    for (const value of raw) {
        const text = cleanLine(value, MAX_TASK_LEN);
        if (!text) continue;
        list.push(text);
        if (list.length >= MAX_TASKS) break;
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

function parseIndexes(text) {
    try {
        const value = JSON.parse(text);
        if (!Array.isArray(value)) return [];
        const list = [];
        for (const item of value) {
            const index = Number(item);
            if (Number.isInteger(index) && index >= 0 && !list.includes(index)) list.push(index);
        }
        return list;
    } catch {
        return [];
    }
}

function kindOf(row) {
    return row && row.kind === 'planner' ? 'planner' : 'classwork';
}

function publicAssignment(row, extra) {
    return Object.assign({
        id: row.id,
        classId: row.class_id,
        teacherId: row.teacher_id,
        title: row.title,
        notes: row.notes || '',
        kind: kindOf(row),
        lessonIds: parseIds(row.lesson_ids),
        tasks: parseIds(row.tasks),
        dueAt: row.due_at || 0,
        createdAt: row.created_at,
    }, extra || {});
}

/* The fields a teacher fills in, checked once for create and update. */
function readAssignmentFields(value) {
    const title = cleanLine(value.title, MAX_TITLE);
    if (!title) return { error: 'Give the assignment a title.', field: 'title' };

    const kind = value.kind === 'planner' ? 'planner' : 'classwork';
    let lessonIds = [];
    let tasks = [];
    if (kind === 'planner') {
        tasks = cleanTasks(value.tasks);
        if (!tasks.length) {
            return { error: 'Add at least one planner task.', field: 'tasks' };
        }
    } else {
        lessonIds = cleanLessonIds(value.lessonIds);
        if (!lessonIds.length) {
            return { error: 'Pick at least one lesson for the assignment.', field: 'lessons' };
        }
    }

    const notes = cleanNotes(value.notes);
    const dueAt = Math.floor(Number(value.dueAt) || 0);
    if (!Number.isFinite(dueAt) || dueAt < 0 || dueAt > MAX_DUE) {
        return { error: 'That due date is not valid.', field: 'dueAt' };
    }
    return { kind, title, notes, lessonIds, tasks, dueAt };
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

/* Work out one student's progress on one assignment. */
function progressFor(row, student, courseCompleted, savedRow) {
    const kind = kindOf(row);
    const tasks = Array.isArray(row.tasks) ? row.tasks : parseIds(row.tasks);
    const lessonIds = Array.isArray(row.lessonIds) ? row.lessonIds : parseIds(row.lesson_ids);
    if (kind === 'planner') {
        const doneTasks = parseIndexes(savedRow && savedRow.done_tasks)
            .filter(index => index < tasks.length)
            .sort((a, b) => a - b);
        const complete = tasks.length > 0 && doneTasks.length === tasks.length;
        return {
            done: doneTasks.length,
            total: tasks.length,
            complete,
            source: complete ? 'classroom' : '',
            doneTasks,
            doneAt: complete && savedRow ? (savedRow.done_at || 0) : 0,
        };
    }
    const doneIds = lessonIds.filter(id => courseCompleted.includes(id));
    const courseDone = isComplete(lessonIds, courseCompleted);
    const classroomDone = !!savedRow;
    const complete = courseDone || classroomDone;
    return {
        done: doneIds.length,
        total: lessonIds.length,
        complete,
        source: courseDone ? 'courses' : (classroomDone ? 'classroom' : ''),
        doneIds,
        classroomDone,
        doneAt: savedRow ? (savedRow.done_at || 0) : 0,
    };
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

    const doneRows = await env.DB.prepare(
        `SELECT d.assignment_id AS assignment_id, d.student_id AS student_id,
                d.source AS source, d.done_tasks AS done_tasks, d.done_at AS done_at
           FROM assignment_done d JOIN assignments a ON a.id = d.assignment_id
          WHERE a.class_id = ?`
    ).bind(chosen.id).all();
    const doneByAssignment = new Map();
    for (const row of doneRows.results || []) {
        if (!doneByAssignment.has(row.assignment_id)) {
            doneByAssignment.set(row.assignment_id, new Map());
        }
        doneByAssignment.get(row.assignment_id).set(row.student_id, row);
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
        const doneMap = doneByAssignment.get(row.id) || new Map();
        let doneCount = 0;
        const progress = students.map(student => {
            const saved = doneMap.get(student.id) || null;
            const info = progressFor(item, student, student.completed, saved);
            if (info.complete) doneCount++;
            const noteRow = info.complete ? notes.get(student.id) : null;
            return {
                id: student.id,
                name: student.name,
                done: info.done,
                total: info.total,
                complete: info.complete,
                source: info.source,
                doneTasks: info.doneTasks || [],
                doneIds: info.doneIds || [],
                classroomDone: info.classroomDone === true,
                doneAt: info.doneAt || 0,
                note: noteRow ? noteRow.note : '',
                link: noteRow ? noteRow.link : '',
                noteAt: noteRow ? noteRow.updated_at : 0,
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
        kind: fields.kind,
        lesson_ids: JSON.stringify(fields.lessonIds),
        tasks: JSON.stringify(fields.tasks),
        due_at: fields.dueAt,
        created_at: Date.now(),
    };
    await env.DB.prepare(
        `INSERT INTO assignments
            (id, teacher_id, class_id, title, notes, kind, lesson_ids, tasks, due_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(row.id, row.teacher_id, row.class_id, row.title, row.notes, row.kind,
        row.lesson_ids, row.tasks, row.due_at, row.created_at).run();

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
        kind: fields.kind,
        lesson_ids: JSON.stringify(fields.lessonIds),
        tasks: JSON.stringify(fields.tasks),
        due_at: fields.dueAt,
        created_at: row.created_at,
    };
    const statements = [
        env.DB.prepare(
            `UPDATE assignments
                SET title = ?, notes = ?, kind = ?, lesson_ids = ?, tasks = ?, due_at = ?
              WHERE id = ?`
        ).bind(updated.title, updated.notes, updated.kind, updated.lesson_ids,
            updated.tasks, updated.due_at, updated.id),
    ];
    /* Changing the type starts progress again: old checkmarks no longer
       match the new lesson or task list. */
    if (kindOf(row) !== fields.kind) {
        statements.push(env.DB.prepare('DELETE FROM assignment_done WHERE assignment_id = ?').bind(row.id));
        statements.push(env.DB.prepare('DELETE FROM assignment_notes WHERE assignment_id = ?').bind(row.id));
    }
    await env.DB.batch(statements);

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
        env.DB.prepare('DELETE FROM assignment_done WHERE assignment_id = ?').bind(row.id),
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

    const doneRows = await env.DB.prepare(
        'SELECT assignment_id, source, done_tasks, done_at, updated_at FROM assignment_done WHERE student_id = ?'
    ).bind(user.id).all();
    const doneMap = new Map();
    for (const row of doneRows.results || []) doneMap.set(row.assignment_id, row);

    const state = await loadProgress(env, user.id);
    const completed = completedIds(state);

    const assignments = (rows.results || []).map(row => {
        const item = publicAssignment(row);
        const info = progressFor(item, user, completed, doneMap.get(row.id) || null);
        const saved = info.complete ? notes.get(row.id) : null;
        return publicAssignment(row, {
            teacherName: row.teacher_name || null,
            total: info.total,
            doneCount: info.done,
            done: info.complete,
            source: info.source,
            doneIds: info.doneIds || [],
            doneTasks: info.doneTasks || [],
            classroomDone: info.classroomDone === true,
            doneAt: info.doneAt || 0,
            note: saved ? saved.note : '',
            link: saved ? saved.link : '',
            noteAt: saved ? saved.updated_at : 0,
        });
    });

    return reply(request, { ok: true, assignments });
}

/* ---------- A student finishes work inside the classroom ---------- */
export async function handleAssignmentComplete(request, env) {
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

    const now = Date.now();
    const kind = kindOf(row);
    const existing = await env.DB.prepare(
        'SELECT * FROM assignment_done WHERE assignment_id = ? AND student_id = ?'
    ).bind(row.id, user.id).first();

    if (kind === 'planner') {
        const tasks = parseIds(row.tasks);
        const index = Number(value.taskIndex);
        if (!Number.isInteger(index) || index < 0 || index >= tasks.length) {
            return fail(request, 400, 'Pick a planner task to tick.');
        }
        const wantDone = value.done !== false;
        let doneTasks = parseIndexes(existing && existing.done_tasks)
            .filter(item => item >= 0 && item < tasks.length);
        if (wantDone) {
            if (!doneTasks.includes(index)) doneTasks.push(index);
        } else {
            doneTasks = doneTasks.filter(item => item !== index);
        }
        doneTasks.sort((a, b) => a - b);

        if (!doneTasks.length) {
            if (existing) {
                await env.DB.prepare(
                    'DELETE FROM assignment_done WHERE assignment_id = ? AND student_id = ?'
                ).bind(row.id, user.id).run();
            }
            return reply(request, {
                ok: true,
                assignmentId: row.id,
                done: false,
                doneTasks: [],
                doneCount: 0,
                total: tasks.length,
                doneAt: 0,
            });
        }

        const complete = tasks.length > 0 && doneTasks.length === tasks.length;
        const doneAt = complete ? ((existing && existing.done_at) || now) : 0;
        await env.DB.prepare(
            `INSERT INTO assignment_done
                (assignment_id, student_id, source, done_tasks, done_at, updated_at)
             VALUES (?, ?, 'classroom', ?, ?, ?)
             ON CONFLICT (assignment_id, student_id) DO UPDATE SET
               source = 'classroom', done_tasks = excluded.done_tasks,
               done_at = excluded.done_at, updated_at = excluded.updated_at`
        ).bind(row.id, user.id, JSON.stringify(doneTasks), doneAt, now).run();

        return reply(request, {
            ok: true,
            assignmentId: row.id,
            done: complete,
            doneTasks,
            doneCount: doneTasks.length,
            total: tasks.length,
            doneAt,
        });
    }

    const wantDone = value.done !== false;
    if (!wantDone) {
        await env.DB.prepare(
            'DELETE FROM assignment_done WHERE assignment_id = ? AND student_id = ?'
        ).bind(row.id, user.id).run();
        return reply(request, {
            ok: true,
            assignmentId: row.id,
            done: false,
            classroomDone: false,
            doneAt: 0,
        });
    }

    await env.DB.prepare(
        `INSERT INTO assignment_done
            (assignment_id, student_id, source, done_tasks, done_at, updated_at)
         VALUES (?, ?, 'classroom', '[]', ?, ?)
         ON CONFLICT (assignment_id, student_id) DO UPDATE SET
           source = 'classroom', done_tasks = '[]',
           done_at = excluded.done_at, updated_at = excluded.updated_at`
    ).bind(row.id, user.id, now, now).run();

    return reply(request, {
        ok: true,
        assignmentId: row.id,
        done: true,
        classroomDone: true,
        doneAt: now,
    });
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
    const savedDone = await env.DB.prepare(
        'SELECT * FROM assignment_done WHERE assignment_id = ? AND student_id = ?'
    ).bind(row.id, user.id).first();
    const info = progressFor(publicAssignment(row), user, completedIds(state), savedDone);
    if (!info.complete) {
        return fail(request, 400, 'Finish the assignment first.');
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
