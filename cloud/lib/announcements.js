/* Class announcements: a teacher posts a short message to one class;
   every student in that class sees it on their account page.

     GET  /api/teacher/announcements        ?classId=  -> list
     POST /api/teacher/announcements        { classId, body }
     POST /api/teacher/announcements/delete { announcementId }
     GET  /api/announcements                -> the signed-in student's list
*/

import { reply, fail, readJson } from './http.js';
import { currentSession } from './session.js';
import { isTeacherRole } from './edu.js';
import { isAdminEmail } from './admin.js';
import { randomToken } from './crypto.js';
import { classFor } from './assignments.js';

const MAX_BODY = 300;
const MAX_ANNOUNCEMENTS = 100;

function cleanBody(value) {
    return String(value || '')
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, MAX_BODY);
}

function publicAnnouncement(row, extra) {
    return Object.assign({
        id: row.id,
        classId: row.class_id,
        teacherId: row.teacher_id,
        body: row.body,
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

/* ---------- The teacher's list for one class ---------- */
export async function handleTeacherAnnouncements(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;

    const url = new URL(request.url);
    const chosen = await classFor(env, who.user, url.searchParams.get('classId') || '');
    if (!chosen) return reply(request, { ok: true, classId: null, announcements: [] });

    const rows = await env.DB.prepare(
        'SELECT * FROM announcements WHERE class_id = ? ORDER BY created_at DESC LIMIT 50'
    ).bind(chosen.id).all();

    return reply(request, {
        ok: true,
        classId: chosen.id,
        className: chosen.name,
        announcements: (rows.results || []).map(row => publicAnnouncement(row)),
    });
}

/* ---------- A teacher posts an announcement ---------- */
export async function handleAnnouncementCreate(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const value = body.value || {};
    const text = cleanBody(value.body);
    if (!text) return fail(request, 400, 'Type a message first.', 'body');

    const classId = String(value.classId || '').trim();
    const chosen = await classFor(env, who.user, classId);
    if (!chosen) return fail(request, 404, 'That class does not exist.');

    const count = await env.DB.prepare(
        'SELECT COUNT(*) AS total FROM announcements WHERE class_id = ?'
    ).bind(chosen.id).first();
    if ((count && count.total) >= MAX_ANNOUNCEMENTS) {
        return fail(request, 400, 'This class has the most announcements it can hold. Delete an old one first.');
    }

    const row = {
        id: 'an_' + randomToken(9),
        teacher_id: who.user.id,
        class_id: chosen.id,
        body: text,
        created_at: Date.now(),
    };
    await env.DB.prepare(
        `INSERT INTO announcements (id, teacher_id, class_id, body, created_at)
         VALUES (?, ?, ?, ?, ?)`
    ).bind(row.id, row.teacher_id, row.class_id, row.body, row.created_at).run();

    return reply(request, {
        ok: true,
        classId: chosen.id,
        announcement: publicAnnouncement(row),
    });
}

/* ---------- A teacher deletes an announcement ---------- */
export async function handleAnnouncementDelete(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;

    const body = await readJson(request);
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');
    const id = String((body.value && body.value.announcementId) || '').trim();
    if (!id) return fail(request, 400, 'Which announcement?');

    const row = await env.DB.prepare('SELECT * FROM announcements WHERE id = ?')
        .bind(id).first();
    if (!row) return fail(request, 404, 'That announcement does not exist.');
    if (row.teacher_id !== who.user.id && !isAdminEmail(env, who.user.email)) {
        return fail(request, 403, 'That announcement belongs to another teacher.');
    }

    await env.DB.prepare('DELETE FROM announcements WHERE id = ?').bind(row.id).run();
    return reply(request, { ok: true, announcementId: row.id });
}

/* ---------- A student's class announcements ---------- */
export async function handleMyAnnouncements(request, env) {
    const who = await signedIn(request, env);
    if (who.error) return who.error;
    const user = who.user;

    if (user.role !== 'student' || !user.classId) {
        return reply(request, { ok: true, announcements: [] });
    }

    const rows = await env.DB.prepare(
        `SELECT a.*, t.name AS teacher_name
           FROM announcements a LEFT JOIN users t ON t.id = a.teacher_id
          WHERE a.class_id = ?
          ORDER BY a.created_at DESC LIMIT 30`
    ).bind(user.classId).all();

    const announcements = (rows.results || []).map(row => publicAnnouncement(row, {
        teacherName: row.teacher_name || null,
    }));
    return reply(request, { ok: true, announcements });
}
