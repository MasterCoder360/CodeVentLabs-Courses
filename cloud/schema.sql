-- CodeVent Labs — accounts database schema (Cloudflare D1 / SQLite).
-- The Worker also creates these tables on first use, so running this
-- by hand is only needed when migrating to a fresh database.

CREATE TABLE IF NOT EXISTS users (
    id             TEXT PRIMARY KEY,
    name           TEXT NOT NULL,
    email          TEXT NOT NULL UNIQUE,  -- stored lowercase
    password_hash  TEXT NOT NULL,         -- PBKDF2-SHA256, hex
    salt           TEXT NOT NULL,         -- random 16 bytes, hex
    created_at     INTEGER NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    role           TEXT NOT NULL DEFAULT 'learner',  -- 'learner' | 'student' | 'teacher'
    teacher_id     TEXT,                             -- a student's teacher
    class_code     TEXT,                             -- a teacher's join code (unique)
    class_id       TEXT                              -- the class a student belongs to
);

-- A teacher can have several classes; each one has its own join code.
CREATE TABLE IF NOT EXISTS classes (
    id         TEXT PRIMARY KEY,
    teacher_id TEXT NOT NULL,
    name       TEXT NOT NULL,
    code       TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS classes_teacher ON classes (teacher_id);

-- Live Quiz games, the players in them and every answer.
CREATE TABLE IF NOT EXISTS live_games (
    id         TEXT PRIMARY KEY,
    code       TEXT NOT NULL UNIQUE,
    teacher_id TEXT NOT NULL,
    class_id   TEXT,
    title      TEXT NOT NULL,
    questions  TEXT NOT NULL,
    phase      TEXT NOT NULL DEFAULT 'lobby',
    q_index    INTEGER NOT NULL DEFAULT 0,
    q_started  INTEGER NOT NULL DEFAULT 0,
    q_deadline INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS live_players (
    game_id   TEXT NOT NULL,
    player_id TEXT NOT NULL,
    user_id   TEXT,
    name      TEXT NOT NULL,
    score     INTEGER NOT NULL DEFAULT 0,
    joined_at INTEGER NOT NULL,
    last_seen INTEGER NOT NULL,
    PRIMARY KEY (game_id, player_id)
);

CREATE TABLE IF NOT EXISTS live_answers (
    game_id   TEXT NOT NULL,
    q_index   INTEGER NOT NULL,
    player_id TEXT NOT NULL,
    choice    INTEGER NOT NULL,
    correct   INTEGER NOT NULL DEFAULT 0,
    points    INTEGER NOT NULL DEFAULT 0,
    ms        INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (game_id, q_index, player_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS users_class_code
    ON users (class_code) WHERE class_code IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,          -- SHA-256 of the bearer token
    user_id    TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);

CREATE TABLE IF NOT EXISTS progress (
    user_id    TEXT PRIMARY KEY,
    data       TEXT NOT NULL,             -- JSON progress document
    updated_at INTEGER NOT NULL
);

-- Emailed one-time links: email verification and password resets.
CREATE TABLE IF NOT EXISTS email_tokens (
    token_hash TEXT PRIMARY KEY,          -- SHA-256 of the emailed token
    user_id    TEXT NOT NULL,
    kind       TEXT NOT NULL,             -- 'verify' | 'reset'
    email      TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    used_at    INTEGER                    -- set when the link is used
);

CREATE INDEX IF NOT EXISTS email_tokens_user ON email_tokens (user_id, kind);

-- Social sign-in: which GitHub / Google account belongs to which user.
CREATE TABLE IF NOT EXISTS identities (
    provider    TEXT NOT NULL,            -- 'github' | 'google'
    provider_id TEXT NOT NULL,
    user_id     TEXT NOT NULL,
    created_at  INTEGER NOT NULL,
    PRIMARY KEY (provider, provider_id)
);

CREATE INDEX IF NOT EXISTS identities_user ON identities (user_id);

-- Short-lived CSRF state for an OAuth round trip.
CREATE TABLE IF NOT EXISTS oauth_states (
    state_hash TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    redirect   TEXT NOT NULL              -- where to send the browser back
);

-- Messages from the owner to an account, and replies back.
-- user_id is the account the thread belongs to; sender is 'admin' or 'user';
-- read_at is 0 until the message is shown in the pop-up.
CREATE TABLE IF NOT EXISTS messages (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL,
    sender     TEXT NOT NULL DEFAULT 'admin',
    body       TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    read_at    INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS messages_user ON messages (user_id, created_at);

-- Assignments from a teacher to one class: lessons from Courses or a
-- planner checklist, with a due date. lesson_ids and tasks are JSON arrays;
-- due_at is 0 when there is no date.
CREATE TABLE IF NOT EXISTS assignments (
    id         TEXT PRIMARY KEY,
    teacher_id TEXT NOT NULL,
    class_id   TEXT NOT NULL,
    title      TEXT NOT NULL,
    notes      TEXT NOT NULL DEFAULT '',
    lesson_ids TEXT NOT NULL,
    kind       TEXT NOT NULL DEFAULT 'classwork',
    tasks      TEXT NOT NULL DEFAULT '[]',
    due_at     INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS assignments_class ON assignments (class_id, created_at);

-- A student's short note and link for a finished assignment.
CREATE TABLE IF NOT EXISTS assignment_notes (
    assignment_id TEXT NOT NULL,
    student_id    TEXT NOT NULL,
    note          TEXT NOT NULL DEFAULT '',
    link          TEXT NOT NULL DEFAULT '',
    updated_at    INTEGER NOT NULL,
    PRIMARY KEY (assignment_id, student_id)
);

-- Work a student finishes inside the classroom. For classwork a row means
-- the student marked it done; for planner tasks done_tasks holds the ticked
-- task indexes. A save of Courses progress cannot change these rows.
CREATE TABLE IF NOT EXISTS assignment_done (
    assignment_id TEXT NOT NULL,
    student_id    TEXT NOT NULL,
    source        TEXT NOT NULL DEFAULT 'classroom',
    done_tasks    TEXT NOT NULL DEFAULT '[]',
    done_at       INTEGER NOT NULL DEFAULT 0,
    updated_at    INTEGER NOT NULL,
    PRIMARY KEY (assignment_id, student_id)
);

CREATE INDEX IF NOT EXISTS assignment_done_student ON assignment_done (student_id);

-- Announcements from a teacher to one class.
CREATE TABLE IF NOT EXISTS announcements (
    id         TEXT PRIMARY KEY,
    teacher_id TEXT NOT NULL,
    class_id   TEXT NOT NULL,
    body       TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS announcements_class ON announcements (class_id, created_at);

-- Certificates: an award for one learner, made by the site owner or by that
-- learner's teacher. The names are copied here when the certificate is made.
CREATE TABLE IF NOT EXISTS certificates (
    id           TEXT PRIMARY KEY,
    learner_id   TEXT NOT NULL,
    learner_name TEXT NOT NULL,
    issuer_id    TEXT NOT NULL,
    issuer_name  TEXT NOT NULL,
    issuer_role  TEXT NOT NULL,
    created_at   INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS certificates_learner ON certificates (learner_id, created_at);

-- Study Planner: the plan document saved per account.
CREATE TABLE IF NOT EXISTS planner_progress (
    user_id    TEXT PRIMARY KEY,
    data       TEXT NOT NULL,             -- JSON planner document
    updated_at INTEGER NOT NULL
);
