/* Live Quiz: a teacher hosts a class game, students join with a code.

   The model is a small state machine kept in D1, so the site stays a
   static page and no extra service is needed. Every browser polls its
   state about once a second.

     lobby    players join, the host waits
     question the question is open until its timer runs out
     reveal   the answer and the score counts are shown
     final    the last leaderboard

   Routes:

     POST /api/live/create   { classId, title, questions }  -> game + code
     GET  /api/live/host     ?gameId                        -> host view
     POST /api/live/control  { gameId, action }             -> start/next/…
     POST /api/live/join     { code, name }                 -> playerId
     GET  /api/live/state    ?gameId&playerId               -> player view
     POST /api/live/answer   { gameId, playerId, qIndex, choice }

   A player is a random id kept in the browser: no account is needed to
   play, so a kid can join from any device. Answers are scored here, by
   speed, and only once per question. */

import { reply, fail, readJson } from './http.js';
import { currentSession } from './session.js';
import { isTeacherRole } from './edu.js';
import { isAdminEmail } from './admin.js';
import { randomToken } from './crypto.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const MAX_QUESTIONS = 30;
const MAX_NAME = 24;
const MAX_TITLE = 60;
const BASE_POINTS = 500;
const SPEED_POINTS = 500;

const ACTIONS = ['start', 'reveal', 'next', 'end', 'reset'];

async function newGameCode(env) {
    for (let attempt = 0; attempt < 12; attempt++) {
        let code = '';
        for (const byte of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) {
            code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
        }
        const taken = await env.DB.prepare('SELECT id FROM live_games WHERE code = ?')
            .bind(code).first();
        if (!taken) return code;
    }
    throw new Error('Could not make a free game code');
}

function cleanText(value, max) {
    return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function cleanQuestions(raw) {
    if (!Array.isArray(raw) || !raw.length) return { error: 'Add at least one question.' };
    if (raw.length > MAX_QUESTIONS) {
        return { error: 'A quiz can hold up to ' + MAX_QUESTIONS + ' questions.' };
    }
    const list = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') return { error: 'One question is not valid.' };
        const prompt = cleanText(item.prompt, 280);
        if (!prompt) return { error: 'Every question needs text.' };
        const options = (Array.isArray(item.options) ? item.options : [])
            .map(option => cleanText(option, 120));
        if (options.length < 2 || options.length > 6) {
            return { error: 'A question needs two to six answers.' };
        }
        if (options.some(option => !option)) return { error: 'Every answer needs text.' };
        const answer = Math.floor(Number(item.answer));
        if (!Number.isFinite(answer) || answer < 0 || answer >= options.length) {
            return { error: 'Mark the correct answer of every question.' };
        }
        const seconds = Math.min(60, Math.max(5, Math.floor(Number(item.time) || 20)));
        list.push({ prompt, options, answer, seconds });
    }
    return { list };
}

function parseQuestions(game) {
    try {
        const value = JSON.parse(game.questions);
        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
}

function publicGame(game) {
    return {
        id: game.id,
        code: game.code,
        title: game.title,
        classId: game.class_id || null,
        phase: game.phase,
        index: game.q_index,
        deadline: game.q_deadline || 0,
    };
}

async function signedInTeacher(request, env) {
    const session = await currentSession(request, env);
    if (!session) return { error: fail(request, 401, 'Please sign in.') };
    const user = session.user;
    if (!isTeacherRole(user) && !isAdminEmail(env, user.email)) {
        return { error: fail(request, 403, 'This page is for teachers.') };
    }
    return { user, admin: isAdminEmail(env, user.email) };
}

async function hostGame(request, env, gameId) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who;
    const game = await env.DB.prepare('SELECT * FROM live_games WHERE id = ?')
        .bind(gameId).first();
    if (!game) return { error: fail(request, 404, 'That quiz does not exist.') };
    if (game.teacher_id !== who.user.id && !isAdminEmail(env, who.user.email)) {
        return { error: fail(request, 403, 'That quiz belongs to another teacher.') };
    }
    return { game, user: who.user };
}

async function scoreboard(env, gameId) {
    const rows = await env.DB.prepare(
        `SELECT player_id, name, score FROM live_players
          WHERE game_id = ? ORDER BY score DESC, joined_at ASC LIMIT 10`
    ).bind(gameId).all();
    return (rows.results || []).map((row, index) => ({
        rank: index + 1,
        playerId: row.player_id,
        name: row.name,
        score: row.score,
    }));
}

/* The question as students may see it: no answer before the reveal. */
function questionView(game, questions, reveal) {
    const question = questions[game.q_index];
    if (!question) return null;
    return {
        prompt: question.prompt,
        options: question.options,
        seconds: question.seconds,
        answer: reveal ? question.answer : null,
    };
}

/* ---------- Create ---------- */
export async function handleLiveCreate(request, env) {
    const who = await signedInTeacher(request, env);
    if (who.error) return who.error;

    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That quiz is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that quiz.');

    const value = body.value || {};
    const cleaned = cleanQuestions(value.questions);
    if (cleaned.error) return fail(request, 400, cleaned.error, 'questions');

    const title = cleanText(value.title, MAX_TITLE) || 'Class quiz';
    let classId = cleanText(value.classId, 60) || null;
    if (classId) {
        const owned = await env.DB.prepare(
            'SELECT id FROM classes WHERE id = ? AND teacher_id = ?'
        ).bind(classId, who.user.id).first();
        if (!owned) classId = null;
    }

    const code = await newGameCode(env);
    const id = 'lv_' + randomToken(9);
    const now = Date.now();
    await env.DB.prepare(
        `INSERT INTO live_games
             (id, code, teacher_id, class_id, title, questions, phase, q_index,
              q_started, q_deadline, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'lobby', 0, 0, 0, ?, ?)`
    ).bind(id, code, who.user.id, classId, title, JSON.stringify(cleaned.list), now, now).run();

    return reply(request, { ok: true, gameId: id, code, title, total: cleaned.list.length });
}

/* ---------- Host view ---------- */
export async function handleLiveHost(request, env) {
    const url = new URL(request.url);
    const found = await hostGame(request, env, url.searchParams.get('gameId') || '');
    if (found.error) return found.error;

    const game = await env.DB.prepare('SELECT * FROM live_games WHERE id = ?')
        .bind(found.game.id).first();
    const questions = parseQuestions(game);
    const reveal = game.phase === 'reveal' || game.phase === 'final';

    const players = await env.DB.prepare(
        `SELECT player_id, name, score FROM live_players
          WHERE game_id = ? ORDER BY score DESC, joined_at ASC`
    ).bind(game.id).all();

    const counts = new Array((questions[game.q_index] || {}).options?.length || 0).fill(0);
    const answers = await env.DB.prepare(
        'SELECT choice, COUNT(*) AS total FROM live_answers WHERE game_id = ? AND q_index = ? GROUP BY choice'
    ).bind(game.id, game.q_index).all();
    for (const row of answers.results || []) {
        if (row.choice >= 0 && row.choice < counts.length) counts[row.choice] = row.total;
    }

    const answered = await env.DB.prepare(
        'SELECT COUNT(*) AS total FROM live_answers WHERE game_id = ? AND q_index = ?'
    ).bind(game.id, game.q_index).first();

    return reply(request, {
        ok: true,
        game: publicGame(game),
        total: questions.length,
        question: game.phase === 'lobby' ? null : questionView(game, questions, reveal),
        phase: game.phase,
        players: (players.results || []).map((row, index) => ({
            rank: index + 1,
            name: row.name,
            score: row.score,
        })),
        counts,
        answered: answered ? answered.total : 0,
        now: Date.now(),
    });
}

/* ---------- Start, reveal, next, end ---------- */
export async function handleLiveControl(request, env) {
    const body = await readJson(request);
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');
    const value = body.value || {};
    const action = cleanText(value.action, 10);
    if (!ACTIONS.includes(action)) return fail(request, 400, 'Unknown action.');

    const found = await hostGame(request, env, cleanText(value.gameId, 60));
    if (found.error) return found.error;
    const game = await env.DB.prepare('SELECT * FROM live_games WHERE id = ?')
        .bind(found.game.id).first();
    const questions = parseQuestions(game);
    const total = questions.length;
    const now = Date.now();

    let phase = game.phase;
    let index = game.q_index;
    let started = game.q_started;
    let deadline = game.q_deadline;

    if (action === 'start' || action === 'reset') {
        if (action === 'reset') {
            await env.DB.prepare('DELETE FROM live_answers WHERE game_id = ?').bind(game.id).run();
            await env.DB.prepare('UPDATE live_players SET score = 0 WHERE game_id = ?').bind(game.id).run();
        }
        phase = 'question';
        index = 0;
        started = now;
        deadline = now + ((questions[0] && questions[0].seconds) || 20) * 1000;
    } else if (action === 'reveal') {
        phase = 'reveal';
    } else if (action === 'next') {
        if (index + 1 < total) {
            index += 1;
            phase = 'question';
            started = now;
            deadline = now + ((questions[index] && questions[index].seconds) || 20) * 1000;
        } else {
            phase = 'final';
        }
    } else if (action === 'end') {
        phase = 'final';
    }

    await env.DB.prepare(
        `UPDATE live_games SET phase = ?, q_index = ?, q_started = ?, q_deadline = ?, updated_at = ?
          WHERE id = ?`
    ).bind(phase, index, started, deadline, now, game.id).run();

    return reply(request, {
        ok: true,
        phase,
        index,
        total,
        deadline,
        now,
    });
}

/* ---------- A student joins ---------- */
export async function handleLiveJoin(request, env) {
    const body = await readJson(request);
    if (body.tooLarge) return fail(request, 413, 'That request is too large.');
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');
    const value = body.value || {};

    const code = cleanText(value.code, 10).toUpperCase();
    if (!/^[A-Z0-9]{4,10}$/.test(code)) {
        return fail(request, 400, 'Enter the quiz code your teacher gave you.', 'code');
    }

    const game = await env.DB.prepare('SELECT * FROM live_games WHERE code = ?')
        .bind(code).first();
    if (!game) return fail(request, 404, 'No quiz uses that code. Check it and try again.', 'code');
    if (game.phase === 'final') {
        return fail(request, 400, 'That quiz has ended. Ask your teacher for a new one.', 'code');
    }

    let name = cleanText(value.name, MAX_NAME);
    if (!name) return fail(request, 400, 'Type your name so the class can see your score.', 'name');

    const session = await currentSession(request, env);
    const userId = session ? session.user.id : null;
    if (userId && !name) name = session.user.name;

    const playerId = randomToken(12);
    const now = Date.now();
    await env.DB.prepare(
        `INSERT INTO live_players (game_id, player_id, user_id, name, score, joined_at, last_seen)
         VALUES (?, ?, ?, ?, 0, ?, ?)`
    ).bind(game.id, playerId, userId, name, now, now).run();

    return reply(request, {
        ok: true,
        gameId: game.id,
        playerId,
        name,
        title: game.title,
        phase: game.phase,
        total: parseQuestions(game).length,
    });
}

/* ---------- A player's view ---------- */
export async function handleLiveState(request, env) {
    const url = new URL(request.url);
    const gameId = cleanText(url.searchParams.get('gameId'), 60);
    const playerId = cleanText(url.searchParams.get('playerId'), 60);
    if (!gameId || !playerId) return fail(request, 400, 'Which quiz and player?');

    const game = await env.DB.prepare('SELECT * FROM live_games WHERE id = ?')
        .bind(gameId).first();
    if (!game) return fail(request, 404, 'That quiz does not exist.');

    const me = await env.DB.prepare(
        'SELECT player_id, name, score FROM live_players WHERE game_id = ? AND player_id = ?'
    ).bind(gameId, playerId).first();
    if (!me) return fail(request, 404, 'You are not in this quiz. Join again with the code.');

    await env.DB.prepare('UPDATE live_players SET last_seen = ? WHERE game_id = ? AND player_id = ?')
        .bind(Date.now(), gameId, playerId).run();

    const questions = parseQuestions(game);
    const reveal = game.phase === 'reveal' || game.phase === 'final';
    const mine = await env.DB.prepare(
        'SELECT choice, correct, points FROM live_answers WHERE game_id = ? AND q_index = ? AND player_id = ?'
    ).bind(gameId, game.q_index, playerId).first();

    const board = await scoreboard(env, gameId);
    const myRank = board.findIndex(row => row.playerId === playerId) + 1;

    /* A player outside the top ten still sees where they stand. */
    let rank = myRank;
    if (!rank) {
        const ahead = await env.DB.prepare(
            'SELECT COUNT(*) AS total FROM live_players WHERE game_id = ? AND score > ?'
        ).bind(gameId, me.score).first();
        rank = (ahead ? ahead.total : 0) + 1;
    }

    return reply(request, {
        ok: true,
        game: publicGame(game),
        title: game.title,
        total: questions.length,
        phase: game.phase,
        index: game.q_index,
        question: questionView(game, questions, reveal),
        leaderboard: board,
        me: {
            name: me.name,
            score: me.score,
            rank,
            answered: !!mine,
            choice: mine ? mine.choice : null,
            correct: mine ? !!mine.correct : null,
            points: mine ? mine.points : 0,
        },
        now: Date.now(),
    });
}

/* ---------- One answer, scored once ---------- */
export async function handleLiveAnswer(request, env) {
    const body = await readJson(request);
    if (body.invalid) return fail(request, 400, 'We couldn’t read that request.');
    const value = body.value || {};

    const gameId = cleanText(value.gameId, 60);
    const playerId = cleanText(value.playerId, 60);
    const qIndex = Math.floor(Number(value.qIndex));
    const choice = Math.floor(Number(value.choice));

    const game = await env.DB.prepare('SELECT * FROM live_games WHERE id = ?')
        .bind(gameId).first();
    if (!game) return fail(request, 404, 'That quiz does not exist.');
    if (game.phase !== 'question') return fail(request, 400, 'That question is closed.');
    if (qIndex !== game.q_index) return fail(request, 400, 'That is not the question now.');

    const questions = parseQuestions(game);
    const question = questions[qIndex];
    if (!question) return fail(request, 404, 'That question does not exist.');
    if (!Number.isFinite(choice) || choice < 0 || choice >= question.options.length) {
        return fail(request, 400, 'Pick one of the answers.');
    }

    const me = await env.DB.prepare(
        'SELECT score FROM live_players WHERE game_id = ? AND player_id = ?'
    ).bind(gameId, playerId).first();
    if (!me) return fail(request, 404, 'You are not in this quiz.');

    const now = Date.now();
    if (now > game.q_deadline + 1000) return fail(request, 400, 'Time is up for that question.');

    const already = await env.DB.prepare(
        'SELECT choice, correct, points FROM live_answers WHERE game_id = ? AND q_index = ? AND player_id = ?'
    ).bind(gameId, qIndex, playerId).first();
    if (already) {
        return reply(request, {
            ok: true, correct: !!already.correct, points: already.points,
            score: me.score, already: true,
        });
    }

    const correct = choice === question.answer;
    const limit = question.seconds * 1000;
    const left = Math.max(0, Math.min(limit, game.q_deadline - now));
    const points = correct
        ? Math.round(BASE_POINTS + SPEED_POINTS * (left / limit))
        : 0;

    await env.DB.prepare(
        `INSERT INTO live_answers (game_id, q_index, player_id, choice, correct, points, ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(gameId, qIndex, playerId, choice, correct ? 1 : 0, points,
        Math.max(0, limit - left), now).run();

    const score = me.score + points;
    await env.DB.prepare('UPDATE live_players SET score = ? WHERE game_id = ? AND player_id = ?')
        .bind(score, gameId, playerId).run();

    return reply(request, { ok: true, correct, points, score });
}
