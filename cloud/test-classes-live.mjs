/* Local check for classes, the class leaderboard and Live Quiz.
   Run a local Worker first, then: node test-classes-live.mjs
   API=http://127.0.0.1:8787 node test-classes-live.mjs */

const API = process.env.API || 'http://127.0.0.1:8787';
const stamp = Date.now();
const owner = `owner${stamp}@example.com`;

let failures = 0;
function check(name, ok, extra) {
    console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || extra === undefined ? '' : ' -> ' + JSON.stringify(extra)));
    if (!ok) failures++;
}

async function call(path, options = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (options.token) headers.Authorization = 'Bearer ' + options.token;
    const response = await fetch(API + path, {
        method: options.method || 'GET',
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    let data = null;
    try { data = await response.json(); } catch { data = null; }
    return { status: response.status, data: data || {} };
}

const PASSWORD = 'correct-horse-9';

async function signup(name, email) {
    let res = await call('/api/signup', {
        method: 'POST',
        body: { name, email, password: PASSWORD },
    });
    /* A previous run may already own the owner address. */
    if (res.status !== 200 && res.status !== 201) {
        res = await call('/api/login', {
            method: 'POST',
            body: { email, password: PASSWORD },
        });
    }
    if (res.status !== 200 && res.status !== 201) {
        throw new Error('signup ' + email + ' ' + JSON.stringify(res.data));
    }
    return res.data.token;
}

const OWNER_EMAIL = process.env.OWNER_EMAIL || 'raahilaalam0804@gmail.com';

const ownerToken = await signup('Owner', OWNER_EMAIL);
const teacherToken = await signup('Teacher Ada', `teacher${stamp}@example.com`);
const studentToken = await signup('Student Bo', `student${stamp}@example.com`);

const me = await call('/api/me', { token: teacherToken });
const teacherId = me.data.user.id;
const studentMe = await call('/api/me', { token: studentToken });
const studentId = studentMe.data.user.id;

let res = await call('/api/admin/role', {
    token: ownerToken, method: 'POST',
    body: { userId: teacherId, role: 'teacher' },
});
check('owner sets teacher role', res.status === 200, res);

/* The teacher's first class appears on its own. */
res = await call('/api/teacher/classes', { token: teacherToken });
check('teacher has a default class', res.status === 200 && res.data.classes.length === 1, res.data);
const firstClass = res.data.classes[0];

/* A second class, with its own code. */
res = await call('/api/teacher/classes', {
    token: teacherToken, method: 'POST', body: { name: 'Year 5 · B' },
});
check('teacher makes a second class', res.status === 200 && res.data.class.name === 'Year 5 · B', res.data);
const secondClass = res.data.class;
check('class codes differ', firstClass.code !== secondClass.code, { a: firstClass.code, b: secondClass.code });

/* A student joins the second class by its code. */
res = await call('/api/edu/join', {
    token: studentToken, method: 'POST', body: { code: secondClass.code },
});
check('student joins with the class code', res.status === 200 && res.data.classId === secondClass.id, res.data);

/* Progress, so the leaderboard has numbers. */
await call('/api/progress', {
    token: studentToken, method: 'PUT',
    body: { state: { xp: 120, streak: 3, completed: { python: ['l1-1', 'l1-2'] }, scores: { 'l1-1': { acc: 80 } } } },
});

res = await call('/api/teacher/overview?classId=' + secondClass.id, { token: teacherToken });
check('overview filters by class', res.status === 200 && res.data.students.length === 1 && res.data.students[0].id === studentId, res.data.students);
check('overview lists both classes', res.data.classes.length === 2, res.data.classes);

res = await call('/api/teacher/overview?classId=' + firstClass.id, { token: teacherToken });
check('the first class is empty', res.status === 200 && res.data.students.length === 0, res.data.students);

res = await call('/api/teacher/leaderboard?classId=' + secondClass.id, { token: teacherToken });
check('leaderboard ranks the student', res.status === 200 && res.data.leaderboard.length === 1
    && res.data.leaderboard[0].xp === 120 && res.data.leaderboard[0].rank === 1, res.data.leaderboard);

/* Moving a student to the other class moves the leaderboard entry too. */
res = await call('/api/teacher/classes/move', {
    token: teacherToken, method: 'POST', body: { studentId, classId: firstClass.id },
});
check('student moves to another class', res.status === 200 && res.data.classId === firstClass.id, res.data);

res = await call('/api/teacher/leaderboard?classId=' + firstClass.id, { token: teacherToken });
check('leaderboard follows the move', res.data.leaderboard.length === 1, res.data.leaderboard);

/* A learner cannot open the teacher routes. */
res = await call('/api/teacher/classes', { token: studentToken });
check('student is refused the class list', res.status === 403, res.status);

/* ---------- Live Quiz ---------- */
const questions = [
    { prompt: 'What does print() do?', options: ['Shows text', 'Deletes a file', 'Adds numbers', 'Nothing'], answer: 0, time: 20 },
    { prompt: 'Which is text?', options: ['7', '"hi"'], answer: 1, time: 20 },
];

res = await call('/api/live/create', {
    token: teacherToken, method: 'POST',
    body: { classId: firstClass.id, title: 'Unit 1 quiz', questions },
});
check('teacher starts a live quiz', res.status === 200 && /^[A-Z0-9]{6}$/.test(res.data.code), res.data);
const game = res.data;

res = await call('/api/live/create', { token: studentToken, method: 'POST', body: { questions } });
check('a student cannot host a quiz', res.status === 403, res.status);

res = await call('/api/live/create', {
    token: teacherToken, method: 'POST',
    body: { title: 'bad', questions: [{ prompt: 'x', options: ['a', 'b'], answer: 5 }] },
});
check('a bad answer index is refused', res.status === 400, res.status);

const playerA = await call('/api/live/join', {
    method: 'POST', body: { code: game.code, name: 'Bo' },
});
const playerB = await call('/api/live/join', {
    method: 'POST', body: { code: game.code, name: 'Cy' },
});
check('two players join with the code', playerA.status === 200 && playerB.status === 200, [playerA.status, playerB.status]);

res = await call('/api/live/join', { method: 'POST', body: { code: 'ZZZZZZ', name: 'Nobody' } });
check('a wrong code is refused', res.status === 404, res.status);

res = await call('/api/live/host?gameId=' + game.gameId, { token: teacherToken });
check('the host sees the lobby', res.status === 200 && res.data.phase === 'lobby'
    && res.data.players.length === 2 && res.data.question === null, res.data);

res = await call('/api/live/control', {
    token: teacherToken, method: 'POST', body: { gameId: game.gameId, action: 'start' },
});
check('the host starts the game', res.status === 200 && res.data.phase === 'question', res.data);

let state = await call('/api/live/state?gameId=' + game.gameId + '&playerId=' + playerA.data.playerId);
check('a player sees the question without the answer', state.status === 200
    && state.data.question && state.data.question.answer === null, state.data.question);

res = await call('/api/live/answer', {
    method: 'POST',
    body: { gameId: game.gameId, playerId: playerA.data.playerId, qIndex: 0, choice: 0 },
});
check('a correct answer scores', res.status === 200 && res.data.correct === true && res.data.points > 0, res.data);
const firstScore = res.data.score;

res = await call('/api/live/answer', {
    method: 'POST',
    body: { gameId: game.gameId, playerId: playerB.data.playerId, qIndex: 0, choice: 1 },
});
check('a wrong answer scores nothing', res.status === 200 && res.data.correct === false && res.data.points === 0, res.data);

res = await call('/api/live/answer', {
    method: 'POST',
    body: { gameId: game.gameId, playerId: playerA.data.playerId, qIndex: 0, choice: 1 },
});
check('a second answer does not count', res.status === 200 && res.data.points === 0
    || (res.status === 200 && res.data.already === true), res.data);

res = await call('/api/live/control', {
    token: teacherToken, method: 'POST', body: { gameId: game.gameId, action: 'reveal' },
});
state = await call('/api/live/state?gameId=' + game.gameId + '&playerId=' + playerA.data.playerId);
check('the reveal shows the answer', state.data.phase === 'reveal'
    && state.data.question.answer === 0 && state.data.me.correct === true, state.data.me);
check('the score is kept', state.data.me.score === firstScore, state.data.me);

res = await call('/api/live/control', {
    token: teacherToken, method: 'POST', body: { gameId: game.gameId, action: 'next' },
});
state = await call('/api/live/state?gameId=' + game.gameId + '&playerId=' + playerA.data.playerId);
check('the next question opens', res.data.phase === 'question' && state.data.index === 1, { control: res.data, state: state.data.index });

res = await call('/api/live/control', {
    token: teacherToken, method: 'POST', body: { gameId: game.gameId, action: 'reveal' },
});
res = await call('/api/live/control', {
    token: teacherToken, method: 'POST', body: { gameId: game.gameId, action: 'next' },
});
check('the last question ends the game', res.data.phase === 'final', res.data);

state = await call('/api/live/state?gameId=' + game.gameId + '&playerId=' + playerA.data.playerId);
check('the final state has the winner', state.data.phase === 'final'
    && state.data.leaderboard[0].name === 'Bo', state.data.leaderboard);

res = await call('/api/live/host?gameId=' + game.gameId, { token: studentToken });
check('another account cannot host that game', res.status === 403, res.status);

res = await call('/api/live/control', {
    token: teacherToken, method: 'POST', body: { gameId: game.gameId, action: 'reset' },
});
check('play again clears the scores', res.status === 200 && res.data.phase === 'question', res.data);

console.log(failures ? failures + ' check(s) failed' : 'all checks passed');
process.exit(failures ? 1 : 0);
