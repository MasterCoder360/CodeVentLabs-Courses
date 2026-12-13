/* ============================================================
   CodeVent Labs — Live Quiz player (live.html)

   A student types the code their teacher shows, plays on the same page
   and sees the score after every question. No account is needed: the
   browser keeps a random player id, so a join survives a refresh.

   The server does the timing and the scoring; this page only shows the
   state it polls about once a second.
   ============================================================ */

const STORE_KEY = 'cvl_live_v1';

const joinCard = document.getElementById('liveJoinCard');
const joinForm = document.getElementById('liveJoinForm');
const joinCode = document.getElementById('joinCode');
const joinName = document.getElementById('joinName');
const joinBtn = document.getElementById('joinBtn');
const joinError = document.getElementById('joinError');

const playPanel = document.getElementById('livePlay');
const playTitle = document.getElementById('playTitle');
const playProgress = document.getElementById('playProgress');
const playName = document.getElementById('playName');
const playScore = document.getElementById('playScore');
const playRank = document.getElementById('playRank');
const playStatus = document.getElementById('playStatus');
const playQuestion = document.getElementById('playQuestion');
const questionText = document.getElementById('questionText');
const answerGrid = document.getElementById('answerGrid');
const answerTimerBar = document.getElementById('answerTimerBar');
const answerTimerText = document.getElementById('answerTimerText');
const playFeedback = document.getElementById('playFeedback');
const playBoardWrap = document.getElementById('playBoardWrap');
const playBoard = document.getElementById('playBoard');
const leaveBtn = document.getElementById('leaveBtn');

let me = null;            // { gameId, playerId, name, code }
let last = null;          // last state from the server
let offset = 0;           // server clock minus this clock
let pollId = null;
let tickId = null;
let questionKey = '';     // built buttons for this question
let sending = false;

function readStore() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch { return null; }
}

function writeStore(value) {
    try {
        if (value) localStorage.setItem(STORE_KEY, JSON.stringify(value));
        else localStorage.removeItem(STORE_KEY);
    } catch { /* private mode: play with no memory */ }
}

function showError(message) {
    joinError.textContent = message;
    joinError.hidden = false;
}

function hideError() {
    joinError.hidden = true;
    joinError.textContent = '';
}

/* ---------- Joining ---------- */
async function join(code, name) {
    hideError();
    joinBtn.disabled = true;
    try {
        const data = await CLOUD.liveJoin(code, name);
        me = {
            gameId: data.gameId,
            playerId: data.playerId,
            name: data.name,
            code: code,
        };
        writeStore(me);
        openPlay();
        await refresh();
        startPolling();
    } catch (err) {
        showError(err.message || 'Could not join that quiz.');
    } finally {
        joinBtn.disabled = false;
    }
}

function openPlay() {
    joinCard.hidden = true;
    playPanel.hidden = false;
    const code = new URLSearchParams(location.search).get('code');
    if (code) history.replaceState(null, '', 'live.html?code=' + encodeURIComponent(code));
    window.scrollTo({ top: 0 });
}

function leave() {
    stopPolling();
    me = null;
    last = null;
    questionKey = '';
    writeStore(null);
    playPanel.hidden = true;
    joinCard.hidden = false;
    joinName.value = '';
    playBoard.innerHTML = '';
    playFeedback.hidden = true;
}

/* ---------- Polling ---------- */
function startPolling() {
    stopPolling();
    pollId = setInterval(refresh, 1100);
    tickId = setInterval(tick, 250);
}

function stopPolling() {
    if (pollId) clearInterval(pollId);
    if (tickId) clearInterval(tickId);
    pollId = null;
    tickId = null;
}

async function refresh() {
    if (!me) return;
    try {
        const data = await CLOUD.liveState(me.gameId, me.playerId);
        offset = (data.now || Date.now()) - Date.now();
        last = data;
        render(data);
    } catch (err) {
        if (err.status === 404) {
            leave();
            showError(err.message || 'That quiz has gone. Ask your teacher for the code again.');
        }
    }
}

/* ---------- Rendering ---------- */
function render(data) {
    playTitle.textContent = data.title || 'Live quiz';
    playName.textContent = me.name;
    playScore.textContent = String(data.me.score || 0) + ' pts';
    playRank.textContent = data.phase === 'lobby' ? '' : '#' + data.me.rank;

    const total = data.total || 0;
    playProgress.textContent = data.phase === 'lobby'
        ? total + ' question' + (total === 1 ? '' : 's')
        : data.phase === 'final'
            ? 'Finished'
            : 'Question ' + (data.index + 1) + ' of ' + total;

    playFeedback.hidden = true;
    playFeedback.className = 'play-feedback';

    if (data.phase === 'lobby') {
        playStatus.textContent = 'You are in. Waiting for your teacher to start…';
        playStatus.hidden = false;
        playQuestion.hidden = true;
        playBoardWrap.hidden = true;
        questionKey = '';
        return;
    }

    if (data.phase === 'final') {
        playStatus.textContent = data.me.rank === 1
            ? 'You won! Great work.'
            : 'The quiz is over. You came #' + data.me.rank + '.';
        playStatus.hidden = false;
        playQuestion.hidden = true;
        renderBoard(data.leaderboard);
        return;
    }

    const question = data.question;
    if (!question) return;

    playStatus.hidden = true;
    playQuestion.hidden = false;
    questionText.textContent = question.prompt;

    const key = data.index + ':' + data.phase;
    if (key !== questionKey) {
        questionKey = key;
        buildAnswers(question, data);
    } else {
        updateAnswers(data);
    }

    renderBoard(data.leaderboard);

    if (data.phase === 'reveal') {
        playFeedback.textContent = data.me.correct
            ? 'Correct! +' + data.me.points + ' points'
            : (data.me.answered
                ? 'Not this time. The right answer is marked.'
                : 'You did not answer. The right answer is marked.');
        playFeedback.className = 'play-feedback ' + (data.me.correct ? 'good' : 'bad');
        playFeedback.hidden = false;
        answerTimerText.textContent = '';
        answerTimerBar.style.width = '0%';
    } else {
        tick();
    }
}

function buildAnswers(question, data) {
    answerGrid.innerHTML = '';
    question.options.forEach((option, index) => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'answer answer-' + (index % 4);
        button.dataset.index = String(index);
        const key = document.createElement('span');
        key.className = 'answer-key';
        key.textContent = 'ABCD'[index] || String(index + 1);
        button.appendChild(key);
        button.appendChild(document.createTextNode(option));
        button.addEventListener('click', () => pick(index));
        item.appendChild(button);
        answerGrid.appendChild(item);
    });
    updateAnswers(data);
}

function updateAnswers(data) {
    const reveal = data.phase === 'reveal' || data.phase === 'final';
    const answer = data.question ? data.question.answer : null;
    Array.from(answerGrid.querySelectorAll('.answer')).forEach(button => {
        const index = Number(button.dataset.index);
        const picked = data.me.choice === index;
        button.disabled = reveal || data.me.answered || timeLeft() <= 0 || sending;
        button.classList.toggle('picked', picked);
        button.classList.toggle('wrong', picked && reveal && data.me.correct === false);
        button.classList.toggle('right', reveal && answer !== null && index === answer);
    });
}

function renderBoard(rows) {
    if (!rows || !rows.length) {
        playBoardWrap.hidden = true;
        return;
    }
    playBoard.innerHTML = '';
    rows.forEach(row => {
        const item = document.createElement('li');
        if (row.playerId === me.playerId) item.className = 'mine';
        const rank = document.createElement('span');
        rank.className = 'board-rank';
        rank.textContent = '#' + row.rank;
        const name = document.createElement('span');
        name.className = 'board-name';
        name.textContent = row.name + (row.playerId === me.playerId ? ' (you)' : '');
        const score = document.createElement('span');
        score.className = 'board-score';
        score.textContent = String(row.score);
        item.appendChild(rank);
        item.appendChild(name);
        item.appendChild(score);
        playBoard.appendChild(item);
    });
    playBoardWrap.hidden = false;
}

/* ---------- Answering ---------- */
async function pick(choice) {
    if (!me || !last || sending) return;
    if (last.phase !== 'question' || last.me.answered || timeLeft() <= 0) return;
    sending = true;
    updateAnswers(last);
    try {
        const data = await CLOUD.liveAnswer(me.gameId, me.playerId, last.index, choice);
        last.me.answered = true;
        last.me.choice = choice;
        last.me.correct = data.correct;
        last.me.points = data.points;
        last.me.score = data.score;
        playScore.textContent = String(data.score) + ' pts';
        Array.from(answerGrid.querySelectorAll('.answer')).forEach(button => {
            const index = Number(button.dataset.index);
            button.disabled = true;
            button.classList.toggle('picked', index === choice);
        });
        playFeedback.textContent = data.correct
            ? 'Answer sent!'
            : 'Answer sent. Wait for the others.';
        playFeedback.className = 'play-feedback';
        playFeedback.hidden = false;
    } catch (err) {
        playFeedback.textContent = err.message || 'Could not send that answer.';
        playFeedback.className = 'play-feedback bad';
        playFeedback.hidden = false;
    } finally {
        sending = false;
        refresh();
    }
}

/* ---------- Timer ---------- */
function timeLeft() {
    if (!last || !last.game || last.phase !== 'question') return 0;
    return Math.max(0, Math.round((last.game.deadline - (Date.now() + offset)) / 1000));
}

function tick() {
    if (!last || last.phase !== 'question' || !last.question) return;
    if (last.game.deadline) {
        const left = Math.max(0, last.game.deadline - (Date.now() + offset));
        const limit = (last.question.seconds || 20) * 1000;
        answerTimerBar.style.width = Math.min(100, (left / limit) * 100) + '%';
        answerTimerText.textContent = left > 0
            ? Math.ceil(left / 1000) + 's left'
            : 'Time is up';
        if (left <= 0) updateAnswers(last);
    }
}

/* ---------- Wire up ---------- */
joinForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const code = joinCode.value.trim().toUpperCase();
    const name = joinName.value.trim();
    if (!/^[A-Z0-9]{4,10}$/.test(code)) {
        showError('Enter the quiz code your teacher gave you.');
        return;
    }
    if (!name) {
        showError('Type your name so the class can see your score.');
        return;
    }
    join(code, name);
});

leaveBtn.addEventListener('click', () => {
    leave();
    joinCode.value = '';
    hideError();
    joinCode.focus();
});

(function start() {
    const code = new URLSearchParams(location.search).get('code');
    if (code) joinCode.value = code.toUpperCase();
    const stored = readStore();
    if (stored && stored.gameId && stored.playerId) {
        me = stored;
        openPlay();
        refresh().then(() => startPolling()).catch(() => leave());
        return;
    }
    if (code) joinName.focus();
    else joinCode.focus();
})();
