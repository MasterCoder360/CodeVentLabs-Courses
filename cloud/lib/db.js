/* Database schema for the accounts API. Tables are created on first
   use so a fresh D1 database needs no manual migration; cloud/schema.sql
   has the same statements for anyone provisioning by hand. */

let schemaPromise = null;

/* Older databases already have users, so new columns are added with
   ALTER TABLE and a duplicate-column error means "already there". */
async function addColumn(env, sql) {
    try {
        await env.DB.prepare(sql).run();
    } catch (err) {
        const message = String(err && err.message || '').toLowerCase();
        if (!message.includes('duplicate column')) throw err;
    }
}

export function ensureSchema(env) {
    if (!schemaPromise) {
        schemaPromise = (async () => {
            await env.DB.batch([
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    salt TEXT NOT NULL,
                    created_at INTEGER NOT NULL
                )`),
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS sessions (
                    token_hash TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    created_at INTEGER NOT NULL,
                    expires_at INTEGER NOT NULL
                )`),
                env.DB.prepare(`CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)`),
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS progress (
                    user_id TEXT PRIMARY KEY,
                    data TEXT NOT NULL,
                    updated_at INTEGER NOT NULL
                )`),
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS email_tokens (
                    token_hash TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    kind TEXT NOT NULL,
                    email TEXT NOT NULL,
                    created_at INTEGER NOT NULL,
                    expires_at INTEGER NOT NULL,
                    used_at INTEGER
                )`),
                env.DB.prepare(`CREATE INDEX IF NOT EXISTS email_tokens_user ON email_tokens (user_id, kind)`),
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS identities (
                    provider TEXT NOT NULL,
                    provider_id TEXT NOT NULL,
                    user_id TEXT NOT NULL,
                    created_at INTEGER NOT NULL,
                    PRIMARY KEY (provider, provider_id)
                )`),
                env.DB.prepare(`CREATE INDEX IF NOT EXISTS identities_user ON identities (user_id)`),
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS oauth_states (
                    state_hash TEXT PRIMARY KEY,
                    created_at INTEGER NOT NULL,
                    expires_at INTEGER NOT NULL,
                    redirect TEXT NOT NULL
                )`),
            ]);

            await addColumn(env, 'ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
            /* EDU mode: what an account is, which teacher a student
               belongs to, and the code a teacher hands out. */
            await addColumn(env, "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'learner'");
            await addColumn(env, 'ALTER TABLE users ADD COLUMN teacher_id TEXT');
            await addColumn(env, 'ALTER TABLE users ADD COLUMN class_code TEXT');
            await addColumn(env, 'ALTER TABLE users ADD COLUMN class_id TEXT');
            await env.DB.prepare(
                'CREATE UNIQUE INDEX IF NOT EXISTS users_class_code ON users (class_code) WHERE class_code IS NOT NULL'
            ).run();

            /* A teacher can have several classes, each with its own code,
               name and leaderboard. A student belongs to one of them. */
            await env.DB.batch([
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS classes (
                    id TEXT PRIMARY KEY,
                    teacher_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    code TEXT NOT NULL UNIQUE,
                    created_at INTEGER NOT NULL
                )`),
                env.DB.prepare('CREATE INDEX IF NOT EXISTS classes_teacher ON classes (teacher_id)'),

                /* Live Quiz: a host game, its players and their answers.
                   questions holds the JSON question list the host sent. */
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS live_games (
                    id TEXT PRIMARY KEY,
                    code TEXT NOT NULL UNIQUE,
                    teacher_id TEXT NOT NULL,
                    class_id TEXT,
                    title TEXT NOT NULL,
                    questions TEXT NOT NULL,
                    phase TEXT NOT NULL DEFAULT 'lobby',
                    q_index INTEGER NOT NULL DEFAULT 0,
                    q_started INTEGER NOT NULL DEFAULT 0,
                    q_deadline INTEGER NOT NULL DEFAULT 0,
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL
                )`),
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS live_players (
                    game_id TEXT NOT NULL,
                    player_id TEXT NOT NULL,
                    user_id TEXT,
                    name TEXT NOT NULL,
                    score INTEGER NOT NULL DEFAULT 0,
                    joined_at INTEGER NOT NULL,
                    last_seen INTEGER NOT NULL,
                    PRIMARY KEY (game_id, player_id)
                )`),
                                env.DB.prepare(`CREATE TABLE IF NOT EXISTS live_answers (
                    game_id   TEXT NOT NULL,
                    q_index   INTEGER NOT NULL,
                    player_id TEXT NOT NULL,
                    choice    INTEGER NOT NULL,
                    correct   INTEGER NOT NULL DEFAULT 0,
                    points    INTEGER NOT NULL DEFAULT 0,
                    ms        INTEGER NOT NULL DEFAULT 0,
                    created_at INTEGER NOT NULL,
                    PRIMARY KEY (game_id, q_index, player_id)
                )`),

                /* Messages from the owner to an account, and replies back.
                   user_id is the account the thread belongs to; sender is
                   'admin' or 'user'; read_at is 0 until shown in the pop-up. */
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS messages (
                    id         TEXT PRIMARY KEY,
                    user_id    TEXT NOT NULL,
                    sender     TEXT NOT NULL DEFAULT 'admin',
                    body       TEXT NOT NULL,
                    created_at INTEGER NOT NULL,
                    read_at    INTEGER NOT NULL DEFAULT 0
                )`),
                env.DB.prepare('CREATE INDEX IF NOT EXISTS messages_user ON messages (user_id, created_at)'),

                /* Assignments: a teacher gives a class a set of lessons to
                   finish by a date. lesson_ids holds a JSON array of lesson
                   ids; due_at is 0 when there is no due date. */
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS assignments (
                    id         TEXT PRIMARY KEY,
                    teacher_id TEXT NOT NULL,
                    class_id   TEXT NOT NULL,
                    title      TEXT NOT NULL,
                    notes      TEXT NOT NULL DEFAULT '',
                    lesson_ids TEXT NOT NULL,
                    due_at     INTEGER NOT NULL DEFAULT 0,
                    created_at INTEGER NOT NULL
                )`),
                env.DB.prepare('CREATE INDEX IF NOT EXISTS assignments_class ON assignments (class_id, created_at)'),

                /* A student's short note and link for one finished
                   assignment. One row per student and assignment. */
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS assignment_notes (
                    assignment_id TEXT NOT NULL,
                    student_id    TEXT NOT NULL,
                    note          TEXT NOT NULL DEFAULT '',
                    link          TEXT NOT NULL DEFAULT '',
                    updated_at    INTEGER NOT NULL,
                    PRIMARY KEY (assignment_id, student_id)
                )`),

                /* Work a student finishes inside the classroom. For a
                   classwork assignment a row means the student marked it
                   done. For a planner task, done_tasks holds the checklist
                   indexes the student ticked. */
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS assignment_done (
                    assignment_id TEXT NOT NULL,
                    student_id    TEXT NOT NULL,
                    source        TEXT NOT NULL DEFAULT 'classroom',
                    done_tasks    TEXT NOT NULL DEFAULT '[]',
                    done_at       INTEGER NOT NULL DEFAULT 0,
                    updated_at    INTEGER NOT NULL,
                    PRIMARY KEY (assignment_id, student_id)
                )`),
                env.DB.prepare('CREATE INDEX IF NOT EXISTS assignment_done_student ON assignment_done (student_id)'),

                /* Announcements: a teacher's short message to one class. */
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS announcements (
                    id         TEXT PRIMARY KEY,
                    teacher_id TEXT NOT NULL,
                    class_id   TEXT NOT NULL,
                    body       TEXT NOT NULL,
                    created_at INTEGER NOT NULL
                )`),
                env.DB.prepare('CREATE INDEX IF NOT EXISTS announcements_class ON announcements (class_id, created_at)'),

                /* Certificates: an award for one learner, made by the site
                   owner or by that learner's teacher. The learner's and
                   issuer's names are copied here when it is made. */
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS certificates (
                    id           TEXT PRIMARY KEY,
                    learner_id   TEXT NOT NULL,
                    learner_name TEXT NOT NULL,
                    issuer_id    TEXT NOT NULL,
                    issuer_name  TEXT NOT NULL,
                    issuer_role  TEXT NOT NULL,
                    created_at   INTEGER NOT NULL
                )`),
                env.DB.prepare('CREATE INDEX IF NOT EXISTS certificates_learner ON certificates (learner_id, created_at)'),

                /* Study Planner: the plan document saved per account. */
                env.DB.prepare(`CREATE TABLE IF NOT EXISTS planner_progress (
                    user_id    TEXT PRIMARY KEY,
                    data       TEXT NOT NULL,
                    updated_at INTEGER NOT NULL
                )`),
            ]);

            /* Classwork can be lessons from Courses or a planner task
               list. Older databases get the two columns added here. */
            await addColumn(env, "ALTER TABLE assignments ADD COLUMN kind TEXT NOT NULL DEFAULT 'classwork'");
            await addColumn(env, "ALTER TABLE assignments ADD COLUMN tasks TEXT NOT NULL DEFAULT '[]'");
        })().catch(err => {
            schemaPromise = null;          // let the next request retry
            throw err;
        });
    }
    return schemaPromise;
}
