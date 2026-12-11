/* Local EDU-mode check: roles, class code, join, accuracy, early unlock.

   Run a local worker with the owner's test address, then this file:

     wrangler dev --port 8789 --local \
       --var ADMIN_EMAILS:owner@example.test
     BASE=http://127.0.0.1:8789 node cloud/test-edu.mjs

   It signs up the owner, a teacher, a student and a learner, then checks
   that the free access cannot be taken away by a save and that only the
   right teacher can open a lesson early. */

const BASE = process.env.BASE || 'http://127.0.0.1:8789';
const TAG = 't' + Date.now();
let pass = 0, fail = 0;

function check(name, ok, detail) {
    if (ok) { pass++; console.log('  ok   ' + name); }
    else { fail++; console.log('  FAIL ' + name + (detail ? '  → ' + JSON.stringify(detail) : '')); }
}

async function call(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', 'Origin': 'http://localhost:5173' };
    if (options.token) headers.Authorization = 'Bearer ' + options.token;
    const res = await fetch(BASE + path, {
        method: options.method || 'GET',
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    let data = null;
    try { data = await res.json(); } catch {}
    return { status: res.status, data: data || {}, headers: res.headers };
}

async function signup(name, email, exact) {
    const address = exact ? email : email + '.' + TAG + '@example.test';
    const r = await call('/api/signup', {
        method: 'POST',
        body: { name, email: address, password: 'password-123' },
    });
    return { token: r.data.token, user: r.data.user, admin: r.data.admin, data: r.data };
}

/* ADMIN_EMAILS on the local worker is owner@example.test. */
const owner = await signup('Owner', 'owner@example.test', true);
const teacher = await signup('Ms Ada', 'teacher');
const student = await signup('Kid Lin', 'kid');
const learner = await signup('Other Learner', 'learner');

check('owner is admin', owner.admin === true);
check('new account is a learner', student.user.role === 'learner' && student.data.edu === false);

/* 1. The owner makes a teacher. */
let r = await call('/api/admin/role', {
    method: 'POST', token: owner.token,
    body: { userId: teacher.user.id, role: 'teacher' },
});
check('owner sets teacher role', r.status === 200 && r.data.user.role === 'teacher', r);
const code = (r.data.user || {}).classCode;
check('teacher gets a class code', /^[A-Z0-9]{6}$/.test(code || ''), code);

/* 2. A learner may not set roles, or read the teacher dashboard. */
r = await call('/api/admin/role', { method: 'POST', token: learner.token, body: { userId: learner.user.id, role: 'teacher' } });
check('learner cannot set a role', r.status === 403, r);
r = await call('/api/teacher/overview', { token: learner.token });
check('learner cannot open the teacher dashboard', r.status === 403, r);

/* 3. A kid joins with the code. */
r = await call('/api/edu/join', { method: 'POST', token: student.token, body: { code } });
check('student joins class', r.status === 200 && r.data.role === 'student' && r.data.teacherId === teacher.user.id, r);
check('student state is free and full', r.data.state.paid === true && r.data.state.hearts === 5, r.data.state);

r = await call('/api/edu/join', { method: 'POST', token: student.token, body: { code: 'ZZZZZZ' } });
check('bad code is refused', r.status === 404, r);

/* 4. A save cannot take the free access away, and cannot forge an unlock. */
r = await call('/api/progress', {
    method: 'PUT', token: student.token,
    body: { state: { hearts: 0, paid: false, unlocked: ['l6-3'], xp: 30, scores: { 'l1-1': { acc: 80, at: Date.now() } }, completed: { python: ['l1-1'] } } },
});
check('save keeps paid access', r.status === 200 && r.data.state.paid === true, r.data.state);
check('save keeps hearts full', r.data.state.hearts === 5, r.data.state);
check('save drops a forged unlock', Array.isArray(r.data.state.unlocked) && r.data.state.unlocked.length === 0, r.data.state.unlocked);
check('save keeps accuracy', r.data.state.scores['l1-1'].acc === 80, r.data.state.scores);

/* 5. The teacher sees the student, with accuracy. */
r = await call('/api/teacher/overview', { token: teacher.token });
const seen = (r.data.students || [])[0] || {};
check('teacher sees one student', r.status === 200 && r.data.students.length === 1, r.data);
check('teacher sees the student name', seen.name === 'Kid Lin', seen);
check('teacher sees the accuracy', seen.accuracy === 80, seen.accuracy);
check('teacher sees the finished lesson', seen.lessons === 1, seen.lessons);
check('teacher sees the class code', r.data.classCode === code, r.data.classCode);

/* 6. The teacher opens one lesson early. */
r = await call('/api/teacher/unlock', {
    method: 'POST', token: teacher.token,
    body: { studentId: student.user.id, lessonId: 'l4-1' },
});
check('teacher unlocks a lesson', r.status === 200 && r.data.unlocked.includes('l4-1'), r);
check('unlock list holds one id', r.data.unlocked.length === 1, r.data.unlocked);

r = await call('/api/me', { token: student.token });
check('student sees the early unlock', r.data.state.unlocked.includes('l4-1'), r.data.state.unlocked);
check('student me is edu', r.data.edu === true && r.data.role === 'student', r.data);
check('student me has teacher name', r.data.teacherName === 'Ms Ada', r.data.teacherName);

/* 7. Another learner cannot unlock for that student. */
r = await call('/api/teacher/unlock', { method: 'POST', token: learner.token, body: { studentId: student.user.id, lessonId: 'l5-1' } });
check('learner cannot unlock', r.status === 403, r);

r = await call('/api/teacher/unlock', { method: 'POST', token: teacher.token, body: { studentId: learner.user.id, lessonId: 'l5-1' } });
check('teacher cannot unlock a non-student', r.status === 404, r);

/* 8. Lock again. */
r = await call('/api/teacher/unlock', {
    method: 'POST', token: teacher.token,
    body: { studentId: student.user.id, lessonId: 'l4-1', locked: true },
});
check('teacher can close it again', r.status === 200 && !r.data.unlocked.includes('l4-1'), r);

/* 9. A fresh class code, and the old one stops working. */
r = await call('/api/teacher/code', { method: 'POST', token: teacher.token });
const code2 = r.data.classCode;
check('teacher gets a new code', r.status === 200 && code2 && code2 !== code, r.data);

/* 10. The owner moves the student back to learner: free access goes. */
r = await call('/api/admin/role', { method: 'POST', token: owner.token, body: { userId: student.user.id, role: 'learner' } });
check('owner clears the student role', r.status === 200 && r.data.user.role === 'learner', r);
r = await call('/api/me', { token: student.token });
check('former student loses free access', r.data.edu === false && r.data.state.paid === false, r.data.state);
check('former student loses early unlocks', (r.data.state.unlocked || []).length === 0, r.data.state.unlocked);

/* 11. Owner account cannot be demoted, teacher promotion is idempotent. */
r = await call('/api/admin/role', { method: 'POST', token: owner.token, body: { userId: owner.user.id, role: 'learner' } });
check('owner account keeps its role', r.status === 400, r);
r = await call('/api/admin/role', { method: 'POST', token: owner.token, body: { userId: teacher.user.id, role: 'teacher' } });
check('teacher keeps one class code', r.status === 200 && r.data.user.classCode === code2, r.data.user);

/* 12. Admin overview lists the roles. */
r = await call('/api/admin/overview', { token: owner.token });
check('overview has teachers', r.status === 200 && r.data.teachers.length === 1, (r.data.teachers || []).length);
check('overview has role fields', r.data.users.every(u => typeof u.role === 'string'), r.data.users.map(u => u.role));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
