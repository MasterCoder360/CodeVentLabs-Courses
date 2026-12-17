/* ============================================================
   CodeVent Labs — Accounts & Progress API

   A small, dependency-free Worker that gives the courses site real
   accounts in the cloud:

     POST /api/signup            create an account (name, email, password)
     POST /api/login             sign in, returns a session token
     POST /api/logout            revoke the current session
     GET  /api/me                current user, providers and progress
     PUT  /api/progress          save progress for the current user

     POST /api/verify            confirm an email with an emailed token
     POST /api/verify/resend     send a fresh confirmation link
     POST /api/password/forgot   email a reset link
     POST /api/password/reset    set a new password with that link

     GET  /api/oauth/:provider/start      GitHub / Google sign-in
     GET  /api/oauth/:provider/callback   …and the way back

     GET  /api/config            which extras are configured
     GET  /api/ping              health check

     GET  /api/admin/overview    accounts + totals (the owner's session)
     POST /api/admin/grant       give/take hearts, gems or XP (owner's session)
     POST /api/admin/role        set learner / student / teacher (owner)
     POST /api/admin/message     send a message to one account (owner)
     GET  /api/admin/messages    every sent message and reply (owner)

     Message thread for the signed-in account:

     GET  /api/messages          unread messages for me
     POST /api/messages/read     mark messages as read
     POST /api/messages/reply    reply to the owner (or, as owner, to an account)
     GET  /api/admin/users       list accounts   (X-Admin-Token)
     POST /api/admin/prune       delete accounts not in a keep list

   EDU mode (lib/edu.js):

     POST /api/edu/join          join a class with a teacher's code
     GET  /api/classmates       a student's teacher and classmates
     GET  /api/teacher/overview  a teacher's students, progress, accuracy, planner use
     POST /api/teacher/unlock    open or close one lesson early
     POST /api/teacher/code      a fresh class code

   Classes and Live Quiz (lib/edu.js, lib/live.js):

     GET  /api/teacher/classes         a teacher's classes and codes
     POST /api/teacher/classes         make one more class
     POST /api/teacher/classes/rename  set a class name
     POST /api/teacher/classes/move    move a student to another class
     GET  /api/teacher/leaderboard     one class, ranked by XP

   Assignments (lib/assignments.js):

     GET  /api/teacher/assignments     a class's assignments + student progress
     POST /api/teacher/assignments     give a class an assignment
     POST /api/teacher/assignments/update  change one assignment
     POST /api/teacher/assignments/delete  remove one assignment
     GET  /api/assignments             the signed-in student's assignments
     POST /api/assignments/complete    mark classwork done or tick a planner task
     POST /api/assignments/note        add a note or link when finished

   Announcements (lib/announcements.js):

     GET  /api/teacher/announcements   a class's announcements
     POST /api/teacher/announcements   post one to the class
     POST /api/teacher/announcements/delete  remove one
     GET  /api/announcements           the signed-in student's announcements

   Certificates (lib/certificates.js):

     POST /api/teacher/certificate     a teacher gives one to their student
     POST /api/admin/certificate       the owner gives one to any learner
     GET  /api/certificates            the signed-in learner's certificates
     GET  /api/certificate?id=…        one certificate for the printed page

   Study Planner (lib/planner.js):

     GET  /api/planner                 the signed-in account's saved plan
     PUT  /api/planner                 save the plan for the signed-in account

     POST /api/live/create             host a quiz, get a game code
     GET  /api/live/host               the host's view
     POST /api/live/control            start, reveal, next, end
     POST /api/live/join               a student joins with the code
     GET  /api/live/state              a player's view
     POST /api/live/answer             send one answer

   Storage is a D1 database (binding: DB). This file only routes;
   lib/http.js has the shared HTTP helpers, lib/db.js the schema,
   lib/crypto.js + lib/session.js + lib/validate.js the primitives,
   lib/auth.js the account routes, lib/tokens.js email verification and
   password resets, lib/oauth.js social sign-in, lib/admin.js upkeep and
   lib/progress.js the progress documents.
   ============================================================ */

import { corsHeaders, reply, fail, readJson } from './lib/http.js';
import { ensureSchema } from './lib/db.js';
import { handleSignup, handleLogin, handleLogout, handleMe } from './lib/auth.js';
import { currentSession } from './lib/session.js';
import { sanitizeState, loadProgress, saveProgress } from './lib/progress.js';
import {
    applyEdu, handleJoinClass, handleTeacherOverview,
    handleTeacherUnlock, handleTeacherCode, handleAdminRole, isEdu,
    handleTeacherClasses, handleClassCreate, handleClassRename,
    handleClassMove, handleClassLeaderboard, handleClassmates,
} from './lib/edu.js';
import {
    handleLiveCreate, handleLiveHost, handleLiveControl,
    handleLiveJoin, handleLiveState, handleLiveAnswer,
} from './lib/live.js';
import { handleVerify, handleVerifyResend, handleForgot, handleReset } from './lib/tokens.js';
import { handleOauthStart, handleOauthCallback, providerStatus } from './lib/oauth.js';
import { handleAdminOverview, handleAdminGrant, handleAdminUsers, handleAdminPrune } from './lib/admin.js';
import {
    handleAdminSend, handleAdminMessages, handleMessages,
    handleMessagesRead, handleMessageReply,
} from './lib/messages.js';
import {
    handleTeacherAssignments, handleAssignmentCreate,
    handleAssignmentUpdate, handleAssignmentDelete,
    handleMyAssignments, handleAssignmentNote, handleAssignmentComplete,
} from './lib/assignments.js';
import {
    handleTeacherAnnouncements, handleAnnouncementCreate,
    handleAnnouncementDelete, handleMyAnnouncements,
} from './lib/announcements.js';
import {
    handleTeacherCertificate, handleAdminCertificate,
    handleMyCertificates, handleCertificate,
} from './lib/certificates.js';
import { handleGetPlanner, handleSavePlanner } from './lib/planner.js';
import { mailConfigured, siteUrl } from './lib/mail.js';

const VERSION = '15';

async function handleSaveProgress(request, env) {
    const session = await currentSession(request, env);
    if (!session) return fail(request, 401, 'Please sign in.');
    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That progress file is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that progress file.');
    const state = sanitizeState(body.value.state);
    /* Paid access belongs to the owner's decision, never to the browser:
       whatever this request claims, the stored value wins. */
    const stored = await loadProgress(env, session.user.id);
    state.paid = stored.paid === true;
    state.paidAt = stored.paidAt || 0;
    /* A teacher's early unlocks are written by the teacher, never by the
       device that sends a save. */
    state.unlocked = stored.unlocked;
    /* EDU accounts keep their free access and full hearts whatever this
       request claims. */
    if (isEdu(session.user)) {
        applyEdu(state, session.user);
        state.paidAt = stored.paidAt || state.paidAt;
    }
    const savedAt = await saveProgress(env, session.user.id, state);
    return reply(request, { ok: true, savedAt, state });
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: corsHeaders(request) });
        }

        try {
            if (url.pathname === '/' || url.pathname === '/api' || url.pathname === '/api/ping') {
                return reply(request, { ok: true, service: 'codeventlabs-accounts', version: VERSION });
            }

            if (url.pathname === '/api/config' && request.method === 'GET') {
                return reply(request, {
                    ok: true,
                    version: VERSION,
                    site: siteUrl(env),
                    mail: mailConfigured(env),
                    providers: providerStatus(env),
                });
            }

            await ensureSchema(env);

            const post = request.method === 'POST';
            if (url.pathname === '/api/signup' && post) return await handleSignup(request, env);
            if (url.pathname === '/api/login' && post) return await handleLogin(request, env);
            if (url.pathname === '/api/logout' && post) return await handleLogout(request, env);
            if (url.pathname === '/api/me' && request.method === 'GET') return await handleMe(request, env);
            if (url.pathname === '/api/progress' && request.method === 'PUT') return await handleSaveProgress(request, env);
            if (url.pathname === '/api/planner' && request.method === 'GET') return await handleGetPlanner(request, env);
            if (url.pathname === '/api/planner' && request.method === 'PUT') return await handleSavePlanner(request, env);

            if (url.pathname === '/api/verify' && post) return await handleVerify(request, env);
            if (url.pathname === '/api/verify/resend' && post) return await handleVerifyResend(request, env);
            if (url.pathname === '/api/password/forgot' && post) return await handleForgot(request, env);
            if (url.pathname === '/api/password/reset' && post) return await handleReset(request, env);

            const oauth = /^\/api\/oauth\/([a-z]+)\/(start|callback)$/.exec(url.pathname);
            if (oauth) {
                if (oauth[2] === 'start') return await handleOauthStart(request, env, oauth[1], url);
                return await handleOauthCallback(request, env, oauth[1], url);
            }

            if (url.pathname === '/api/edu/join' && post) return await handleJoinClass(request, env);
            if (url.pathname === '/api/classmates' && request.method === 'GET') return await handleClassmates(request, env);
            if (url.pathname === '/api/teacher/overview' && request.method === 'GET') return await handleTeacherOverview(request, env);
            if (url.pathname === '/api/teacher/unlock' && post) return await handleTeacherUnlock(request, env);
            if (url.pathname === '/api/teacher/code' && post) return await handleTeacherCode(request, env);
            if (url.pathname === '/api/teacher/classes' && request.method === 'GET') return await handleTeacherClasses(request, env);
            if (url.pathname === '/api/teacher/classes' && post) return await handleClassCreate(request, env);
            if (url.pathname === '/api/teacher/classes/rename' && post) return await handleClassRename(request, env);
            if (url.pathname === '/api/teacher/classes/move' && post) return await handleClassMove(request, env);
            if (url.pathname === '/api/teacher/leaderboard' && request.method === 'GET') return await handleClassLeaderboard(request, env);
            if (url.pathname === '/api/teacher/assignments' && request.method === 'GET') return await handleTeacherAssignments(request, env);
            if (url.pathname === '/api/teacher/assignments' && post) return await handleAssignmentCreate(request, env);
            if (url.pathname === '/api/teacher/assignments/update' && post) return await handleAssignmentUpdate(request, env);
            if (url.pathname === '/api/teacher/assignments/delete' && post) return await handleAssignmentDelete(request, env);
            if (url.pathname === '/api/assignments' && request.method === 'GET') return await handleMyAssignments(request, env);
            if (url.pathname === '/api/assignments/complete' && post) return await handleAssignmentComplete(request, env);
            if (url.pathname === '/api/assignments/note' && post) return await handleAssignmentNote(request, env);
            if (url.pathname === '/api/teacher/announcements' && request.method === 'GET') return await handleTeacherAnnouncements(request, env);
            if (url.pathname === '/api/teacher/announcements' && post) return await handleAnnouncementCreate(request, env);
            if (url.pathname === '/api/teacher/announcements/delete' && post) return await handleAnnouncementDelete(request, env);
            if (url.pathname === '/api/announcements' && request.method === 'GET') return await handleMyAnnouncements(request, env);
            if (url.pathname === '/api/teacher/certificate' && post) return await handleTeacherCertificate(request, env);
            if (url.pathname === '/api/admin/certificate' && post) return await handleAdminCertificate(request, env);
            if (url.pathname === '/api/certificates' && request.method === 'GET') return await handleMyCertificates(request, env);
            if (url.pathname === '/api/certificate' && request.method === 'GET') return await handleCertificate(request, env);

            if (url.pathname === '/api/live/create' && post) return await handleLiveCreate(request, env);
            if (url.pathname === '/api/live/host' && request.method === 'GET') return await handleLiveHost(request, env);
            if (url.pathname === '/api/live/control' && post) return await handleLiveControl(request, env);
            if (url.pathname === '/api/live/join' && post) return await handleLiveJoin(request, env);
            if (url.pathname === '/api/live/state' && request.method === 'GET') return await handleLiveState(request, env);
            if (url.pathname === '/api/live/answer' && post) return await handleLiveAnswer(request, env);

            if (url.pathname === '/api/messages' && request.method === 'GET') return await handleMessages(request, env);
            if (url.pathname === '/api/messages/read' && post) return await handleMessagesRead(request, env);
            if (url.pathname === '/api/messages/reply' && post) return await handleMessageReply(request, env);

            if (url.pathname === '/api/admin/overview' && request.method === 'GET') return await handleAdminOverview(request, env);
            if (url.pathname === '/api/admin/grant' && post) return await handleAdminGrant(request, env);
            if (url.pathname === '/api/admin/role' && post) return await handleAdminRole(request, env);
            if (url.pathname === '/api/admin/message' && post) return await handleAdminSend(request, env);
            if (url.pathname === '/api/admin/messages' && request.method === 'GET') return await handleAdminMessages(request, env);
            if (url.pathname === '/api/admin/users' && request.method === 'GET') return await handleAdminUsers(request, env);
            if (url.pathname === '/api/admin/prune' && post) return await handleAdminPrune(request, env);

            return fail(request, 404, 'Not found.');
        } catch (err) {
            console.error('accounts api error', err && err.stack || err);
            return fail(request, 500, 'Something went wrong on our side. Please try again.');
        }
    },
};
