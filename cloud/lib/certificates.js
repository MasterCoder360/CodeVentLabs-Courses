/* Certificates: a special award for one learner.

   Only the site owner (admin.html) and a teacher (teacher.html) can
   make one. A teacher can make one only for a student in their own
   class, and the certificate then shows the teacher's name. The owner
   can make one for any account that is not the owner.

     POST /api/teacher/certificate  { studentId }  -> a teacher's student
     POST /api/admin/certificate    { userId }     -> any learner
     GET  /api/certificates                        -> my certificates
     GET  /api/certificate?id=…                    -> one certificate

   The learner's name is copied into the row when the certificate is
   made, so a later name change does not change an old certificate. */

import { reply, fail, readJson } from './http.js';
import { currentSession } from './session.js';
import { isTeacherRole } from './edu.js';
import { isAdminEmail } from './admin.js';
import { randomToken } from './crypto.js';

const MAX_NAME = 60;

function cleanName(value, fallback) {
    const text = String(value || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
    return text || fallback;
}

function publicCertificate(row) {
    const teacher = row.issuer_role === 'teacher';
    return {
        id: row.id,
        learnerName: row.learner_name,
        issuerRole: row.issuer_role,
        issuerName: row.issuer_name,
        teacherName: teacher ? row.issuer_name : null,
        createdAt: row.created_at,
    };
}

async function signedIn(request, env) {
    const session = await currentSession(request, env);
    if (!session) return { error: fail(request, 401, 'Please sign in.') };
    return { user: session.user };
}

async function saveCertificate(env, learner, issuer, issuerRole) {
    const row = {
        id: 'cert_' + randomToken(9),
        learner_id: learner.id,
        learner_name: cleanName(learner.name, 'Learner'),
        issuer_id: issuer.id,
        issuer_name: cleanName(issuer.name, issuerRole === 'teacher' ? 'Teacher' : 'CodeVent Labs'),
        issuer_role: issuerRole,
        created_at: Date.now(),
    };
    await env.DB.prepare(
        `INSERT INTO certificates
           (id, learner_id, learner_name, issuer_id, issuer_name, issuer_role, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(row.id, row.learner_id, row.learner_name, row.issuer_id,
        row.issuer_name, row.issuer_role, row.created_at).run();
    return publicCertificate(row);
}

/* ---------- A teacher makes one for a student in their class ---------- */
export async function handleTeacherCertificate(request, env) {
    const who = await signedIn(request, env);
    if (who.error) return who.error;
    if (!isTeacherRole(who.user)) {
        return fail(request, 403, 'Only a teacher can give a class certificate.');
    }

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const studentId = String((body.value && body.value.studentId) || '').trim();
    if (!studentId) return fail(request, 400, 'Which student?');

    const student = await env.DB.prepare(
        'SELECT id, name, role, teacher_id FROM users WHERE id = ?'
    ).bind(studentId).first();
    if (!student) return fail(request, 404, 'That student does not exist.');
    if (student.role !== 'student' || student.teacher_id !== who.user.id) {
        return fail(request, 403, 'That student is not in your class.');
    }

    const certificate = await saveCertificate(env, student, who.user, 'teacher');
    return reply(request, { ok: true, certificate });
}

/* ---------- The owner makes one for any account ---------- */
export async function handleAdminCertificate(request, env) {
    const who = await signedIn(request, env);
    if (who.error) return who.error;
    if (!isAdminEmail(env, who.user.email)) {
        return fail(request, 403, 'This page is only available to the site owner.');
    }

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const userId = String((body.value && body.value.userId) || '').trim();
    if (!userId) return fail(request, 400, 'Which learner?');

    const learner = await env.DB.prepare(
        'SELECT id, name, email FROM users WHERE id = ?'
    ).bind(userId).first();
    if (!learner) return fail(request, 404, 'That account does not exist.');
    if (isAdminEmail(env, learner.email)) {
        return fail(request, 400, 'The site owner cannot get a certificate.');
    }

    const certificate = await saveCertificate(env, learner, who.user, 'admin');
    return reply(request, { ok: true, certificate });
}

/* ---------- The signed-in learner's certificates ---------- */
export async function handleMyCertificates(request, env) {
    const who = await signedIn(request, env);
    if (who.error) return who.error;

    const rows = await env.DB.prepare(
        `SELECT * FROM certificates
          WHERE learner_id = ?
          ORDER BY created_at DESC LIMIT 100`
    ).bind(who.user.id).all();
    const certificates = (rows.results || []).map(publicCertificate);
    return reply(request, { ok: true, certificates });
}

/* ---------- One certificate by id (for the certificate page) ---------- */
export async function handleCertificate(request, env) {
    const url = new URL(request.url);
    const id = String(url.searchParams.get('id') || '').trim();
    if (!id || id.length > 80) return fail(request, 404, 'That certificate does not exist.');

    const row = await env.DB.prepare('SELECT * FROM certificates WHERE id = ?')
        .bind(id).first();
    if (!row) return fail(request, 404, 'That certificate does not exist.');
    return reply(request, { ok: true, certificate: publicCertificate(row) });
}
