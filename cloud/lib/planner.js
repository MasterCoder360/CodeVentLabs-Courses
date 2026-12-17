/* Study Planner documents.

   The planner keeps its whole state in localStorage under
   "study-planner:v2" as { items, subjects, log, settings }. A signed-in
   account saves that same document in the planner_progress table so the
   plan follows the account to every device.

     GET  /api/planner   the signed-in account's saved plan (or null)
     PUT  /api/planner   save { data } for the signed-in account

   The document is cleaned and size-capped here so a crafted request
   cannot store junk. */

import { reply, fail, readJson } from './http.js';
import { currentSession } from './session.js';

export const MAX_PLANNER_BYTES = 400 * 1024;
const MAX_ENTRIES = 5000;
const MAX_DEPTH = 4;
const MAX_STRING = 2000;
const MAX_KEYS = 80;

function cleanValue(value, depth) {
    if (value === null) return null;
    if (typeof value === 'string') return value.slice(0, MAX_STRING);
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    if (typeof value === 'boolean') return value;
    if (depth >= MAX_DEPTH) return undefined;
    if (Array.isArray(value)) {
        return value.slice(0, MAX_ENTRIES).map(entry => {
            const cleaned = cleanValue(entry, depth + 1);
            return cleaned === undefined ? null : cleaned;
        });
    }
    if (typeof value === 'object') {
        const out = {};
        let count = 0;
        for (const key of Object.keys(value)) {
            if (++count > MAX_KEYS) break;
            if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
            const cleaned = cleanValue(value[key], depth + 1);
            if (cleaned !== undefined) out[key.slice(0, MAX_STRING)] = cleaned;
        }
        return out;
    }
    return undefined;
}

/* Returns a clean planner document, or null when the shape is wrong. */
export function sanitizePlanner(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (!Array.isArray(raw.items) || !Array.isArray(raw.subjects)) return null;
    const clean = cleanValue({
        items: raw.items,
        subjects: raw.subjects,
        log: Array.isArray(raw.log) ? raw.log : [],
        settings: (raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings))
            ? raw.settings : {},
    }, 0);
    if (!clean) return null;
    if (JSON.stringify(clean).length > MAX_PLANNER_BYTES) return null;
    return clean;
}

export async function loadPlanner(env, userId) {
    const row = await env.DB.prepare(
        'SELECT data, updated_at FROM planner_progress WHERE user_id = ?'
    ).bind(userId).first();
    if (!row) return { data: null, updatedAt: 0 };
    try {
        const data = sanitizePlanner(JSON.parse(row.data));
        return { data, updatedAt: row.updated_at || 0 };
    } catch {
        return { data: null, updatedAt: 0 };
    }
}

export async function handleGetPlanner(request, env) {
    const session = await currentSession(request, env);
    if (!session) return fail(request, 401, 'Please sign in.');
    const saved = await loadPlanner(env, session.user.id);
    return reply(request, { ok: true, data: saved.data, updatedAt: saved.updatedAt });
}

export async function handleSavePlanner(request, env) {
    const session = await currentSession(request, env);
    if (!session) return fail(request, 401, 'Please sign in.');

    const body = await readJson(request, MAX_PLANNER_BYTES);
    if (body.tooLarge) return fail(request, 413, 'That plan is too large to save.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that plan.');

    const data = sanitizePlanner(body.value && body.value.data);
    if (!data) return fail(request, 400, 'That plan could not be saved.');

    const now = Date.now();
    await env.DB.prepare(
        `INSERT INTO planner_progress (user_id, data, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
    ).bind(session.user.id, JSON.stringify(data), now).run();

    return reply(request, { ok: true, updatedAt: now, data });
}
