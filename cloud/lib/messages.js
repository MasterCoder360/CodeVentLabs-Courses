/* Owner messages to accounts, and replies from them.

     POST /api/admin/message    { userId, body }  owner sends a message to an account
     GET  /api/admin/messages                      owner lists every message and reply
     GET  /api/messages                            unread messages for the signed-in account
     POST /api/messages/read    { ids: [ ... ] }   mark those messages as read
     POST /api/messages/reply   { body, userId? }  reply (the owner names the account)

   The chosen account sees the message in a large pop-up as soon as the
   course page loads. A reply from the account lands in the owner's inbox
   (and on admin.html), so the conversation can go on. */

import { reply, fail, readJson } from './http.js';
import { currentSession } from './session.js';
import { isAdminEmail } from './admin.js';
import { randomToken } from './crypto.js';

const MAX_BODY = 2000;
const MAX_LIST = 200;
const MAX_UNREAD = 50;

function cleanBody(value) {
    const body = String(value == null ? '' : value).replace(/\r\n/g, '\n').trim();
    if (!body) return { error: 'Write a message first.' };
    if (body.length > MAX_BODY) return { error: `Messages can be up to ${MAX_BODY} characters.` };
    return { value: body };
}

async function ownerSession(request, env) {
    const session = await currentSession(request, env);
    if (!session) return { error: fail(request, 401, 'Please sign in.') };
    if (!isAdminEmail(env, session.user.email)) {
        return { error: fail(request, 403, 'This page is only available to the site owner.') };
    }
    return { session };
}

function rowToMessage(row, includeUser) {
    const message = {
        id: row.id,
        userId: row.user_id,
        sender: row.sender === 'user' ? 'user' : 'admin',
        body: row.body,
        createdAt: row.created_at || 0,
    };
    if (includeUser) {
        message.userName = row.user_name || 'Learner';
        message.userEmail = row.user_email || '';
    }
    if (row.read_at !== undefined) message.readAt = row.read_at || 0;
    return message;
}

/* ---------- Owner: send one message to one account ---------- */
export async function handleAdminSend(request, env) {
    const who = await ownerSession(request, env);
    if (who.error) return who.error;
    const session = who.session;

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const value = body.value || {};
    const userId = typeof value.userId === 'string' ? value.userId.trim() : '';
    if (!userId) return fail(request, 400, 'Which account should get the message?');
    if (userId === session.user.id) return fail(request, 400, 'Pick another account.');
    const text = cleanBody(value.body);
    if (text.error) return fail(request, 400, text.error, 'body');

    const account = await env.DB.prepare('SELECT id, name, email FROM users WHERE id = ?')
        .bind(userId).first();
    if (!account) return fail(request, 404, 'That account does not exist.');

    const id = 'msg_' + randomToken(9);
    const now = Date.now();
    await env.DB.prepare(
        `INSERT INTO messages (id, user_id, sender, body, created_at, read_at)
         VALUES (?, ?, 'admin', ?, ?, 0)`
    ).bind(id, userId, text.value, now).run();

    return reply(request, {
        ok: true,
        message: {
            id, userId, userName: account.name, userEmail: account.email,
            sender: 'admin', body: text.value, createdAt: now, readAt: 0,
        },
    }, 201);
}

/* ---------- Owner: the whole list for admin.html ---------- */
export async function handleAdminMessages(request, env) {
    const who = await ownerSession(request, env);
    if (who.error) return who.error;

    const rows = await env.DB.prepare(
        `SELECT m.id AS id, m.user_id AS user_id, m.sender AS sender, m.body AS body,
                m.created_at AS created_at, m.read_at AS read_at,
                u.name AS user_name, u.email AS user_email
           FROM messages m LEFT JOIN users u ON u.id = m.user_id
          ORDER BY m.created_at DESC LIMIT ?`
    ).bind(MAX_LIST).all();

    const messages = (rows.results || []).map(row => rowToMessage(row, true));
    return reply(request, { ok: true, messages });
}

/* ---------- Inbox: unread messages for the signed-in account ----------
   A learner gets unread messages from the owner. The owner gets unread
   replies from accounts. */
export async function handleMessages(request, env) {
    const session = await currentSession(request, env);
    if (!session) return fail(request, 401, 'Please sign in.');
    const admin = isAdminEmail(env, session.user.email);

    const rows = admin
        ? await env.DB.prepare(
            `SELECT m.id AS id, m.user_id AS user_id, m.sender AS sender, m.body AS body,
                    m.created_at AS created_at, m.read_at AS read_at,
                    u.name AS user_name, u.email AS user_email
               FROM messages m LEFT JOIN users u ON u.id = m.user_id
              WHERE m.read_at = 0 AND m.sender = 'user'
              ORDER BY m.created_at ASC LIMIT ?`
        ).bind(MAX_UNREAD).all()
        : await env.DB.prepare(
            `SELECT m.id AS id, m.user_id AS user_id, m.sender AS sender, m.body AS body,
                    m.created_at AS created_at, m.read_at AS read_at,
                    u.name AS user_name, u.email AS user_email
               FROM messages m LEFT JOIN users u ON u.id = m.user_id
              WHERE m.read_at = 0 AND m.user_id = ? AND m.sender = 'admin'
              ORDER BY m.created_at ASC LIMIT ?`
        ).bind(session.user.id, MAX_UNREAD).all();

    const messages = (rows.results || []).map(row => rowToMessage(row, admin));
    return reply(request, { ok: true, admin, messages });
}

/* ---------- Mark the shown messages as read ---------- */
export async function handleMessagesRead(request, env) {
    const session = await currentSession(request, env);
    if (!session) return fail(request, 401, 'Please sign in.');

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const admin = isAdminEmail(env, session.user.email);
    const raw = Array.isArray(body.value && body.value.ids) ? body.value.ids : [];
    const ids = raw
        .filter(id => typeof id === 'string' && id.length > 0 && id.length <= 60)
        .slice(0, MAX_UNREAD);

    const now = Date.now();
    let marked = 0;
    for (const id of ids) {
        const result = admin
            ? await env.DB.prepare(
                `UPDATE messages SET read_at = ? WHERE id = ? AND read_at = 0 AND sender = 'user'`
            ).bind(now, id).run()
            : await env.DB.prepare(
                `UPDATE messages SET read_at = ? WHERE id = ? AND read_at = 0
                  AND user_id = ? AND sender = 'admin'`
            ).bind(now, id, session.user.id).run();
        marked += (result && result.meta && result.meta.changes) || 0;
    }
    return reply(request, { ok: true, marked });
}

/* ---------- Reply ----------
   A learner replies to the owner: the reply belongs to the learner's own
   thread. The owner replies to a learner: userId names the account. */
export async function handleMessageReply(request, env) {
    const session = await currentSession(request, env);
    if (!session) return fail(request, 401, 'Please sign in.');

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');

    const value = body.value || {};
    const text = cleanBody(value.body);
    if (text.error) return fail(request, 400, text.error, 'body');

    const admin = isAdminEmail(env, session.user.email);
    let userId = session.user.id;
    const sender = admin ? 'admin' : 'user';

    if (admin) {
        userId = typeof value.userId === 'string' ? value.userId.trim() : '';
        if (!userId) return fail(request, 400, 'Which account is this reply for?');
        if (userId === session.user.id) return fail(request, 400, 'Pick another account.');
        const account = await env.DB.prepare('SELECT id FROM users WHERE id = ?')
            .bind(userId).first();
        if (!account) return fail(request, 404, 'That account does not exist.');
    }

    const id = 'msg_' + randomToken(9);
    const now = Date.now();
    await env.DB.prepare(
        `INSERT INTO messages (id, user_id, sender, body, created_at, read_at)
         VALUES (?, ?, ?, ?, ?, 0)`
    ).bind(id, userId, sender, text.value, now).run();

    return reply(request, {
        ok: true,
        message: { id, userId, sender, body: text.value, createdAt: now },
    }, 201);
}
