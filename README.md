# CosmosPark Courses — courses.labs.cosmospark.org

Duolingo-style course map for CodeVent Labs (CosmosPark). Static site, deployable to GitHub Pages as its own repository.

## Files
- `index.html` — courses page (nav, stats bar, unit/path map, modals)
- `script.js` — game logic: XP, gems, hearts, streaks, unlock progression (kept in localStorage under `cvl_courses_v1` and synced to the signed-in account)
- `lessons.js` — lesson content (cards + questions) for the lesson player
- `icons.js` — inline Lucide icon set plus the Python brand mark
- `cloud.js` — client for the accounts API (session token, sign up / sign in, progress sync)
- `account.html`, `account.js`, `account.css` — accounts page
- `admin.html`, `admin.js`, `admin.css` — owner-only dashboard (accounts and course progress)
- `live.html`, `live.js`, `live.css` — the student's side of a Live Quiz
- `certificate.html`, `certificate.js`, `certificate.css` — the printable certificate page
- `world.html` — **CodeVent World**, a block world game with real physics (single-player with bots). The game files live in `assets/` (`world.js`, `world.css`, the Rapier physics engine, two workers and the pixel font). Its brand, logo, menu and footer are changed for CodeVent Labs. Online play, room codes and the shared leaderboard are not switched on: saves and bests stay in the browser. It does not ask quiz questions.
- `style.css` — CodeVent Labs design language + Duolingo palette
- `cloud/` — the accounts & progress API (Cloudflare Worker + D1): `worker.js`, `deploy.json`, `schema.sql`, `test-api.mjs`, and `lib/` (`http`, `db`, `crypto`, `session`, `validate`, `mail`, `auth`, `tokens`, `oauth`, `admin`, `progress`, `edu`, `live`, `messages`, `assignments`, `announcements`, `certificates`)
- `CNAME` — points to `courses.labs.cosmospark.org`

## Accounts & cloud progress
The site stays static; only accounts and progress live in the cloud.

- API: `https://codevent-labs-accounts-u0ia1p.freebuff.site` (production) — Worker in `cloud/worker.js`, D1 database bound as `DB`. The preview copy of the same Worker is `https://codevent-labs-accounts-u0ia1p-preview.freebuff.site`
- Routes: `POST /api/signup`, `POST /api/login`, `POST /api/logout`, `GET /api/me`, `PUT /api/progress`
- Email routes: `POST /api/verify`, `POST /api/verify/resend`, `POST /api/password/forgot`, `POST /api/password/reset`
- Social routes: `GET /api/oauth/{github|google}/start` and `/callback`
- `GET /api/config` reports which extras (mail, providers) this deployment has configured; the page uses it to hide buttons that would not work
- Passwords are stored as salted PBKDF2-SHA256 hashes (the platform caps this at 100,000 iterations); the browser only holds an opaque 60-day session token, and the database stores its SHA-256
- CORS allows exactly `https://courses.labs.cosmospark.org` plus localhost ports for development
- Progress documents are clamped and whitelisted server-side, so only known course/lesson ids, sane counters and today's daily goal and goal streak are stored
- Signing in merges guest progress from the device (union of finished lessons, best of the counters, later date and higher XP or streak for the daily goal) and pushes the result
- Local development: `wrangler dev` with a D1 binding named `DB`
- Moving to another server only means changing `CLOUD_API` in `cloud.js`

### Email verification and password resets
Both use one-time links: a random token is emailed, only its SHA-256 is stored, it is single-use and expires (24 h to confirm an address, 2 h to reset a password). The link opens `account.html#verify=…` or `account.html#reset=…` and the page posts the token back to the API. A reset also confirms the address, invalidates every other session and signs this device in.

Mail is sent through Resend with a plain `fetch` (see `cloud/lib/mail.js`). Set these on the site (Sites → Secrets):

| Name | Value |
| --- | --- |
| `RESEND_API_KEY` | your Resend API key |
| `MAIL_FROM` | e.g. `CodeVent Labs <accounts@labs.cosmospark.org>` — the domain must be verified in Resend |

Until both are set, `GET /api/config` reports `mail: false`, nothing is sent, and the page says so instead of pretending a link is on its way.

### Social sign-in
GitHub and Google use the authorization-code flow, handled entirely by the Worker so no client secret reaches the browser. After sign-in the browser lands on `account.html#session=…`, which stores the token and clears the fragment. An account is matched by provider id first, then by verified email; a new one is created only when neither matches.

| Name | Value |
| --- | --- |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | a GitHub OAuth app |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | a Google OAuth client |

Register the callbacks `https://<api-host>/api/oauth/github/callback` and `https://<api-host>/api/oauth/google/callback`. A provider stays hidden on the page until its two secrets exist.

### Admin
The owner signed in with the account in `ADMIN_EMAILS` can open `admin.html`: it lists every account (name, email, join date, whether the email is confirmed, lessons finished and XP) plus totals, with a search box and a refresh button. `GET /api/admin/overview` is the data behind it and answers `401` when nobody is signed in, `403` for any other account and `200` only for an admin. `ADMIN_EMAILS` is a comma-separated list of addresses (default: the site owner's); `GET /api/me`, sign-in and sign-up also return an `admin` flag so the account page can show the ADMIN link only to that account. The gate is server-side — the page itself holds no data of its own.

### Messages to an account
The owner can send a message to any one account from `admin.html` (the **MESSAGE** button on its row, or **REPLY** on a reply). The message is stored in the `messages` table and pops up in a large modal the next time that account opens the course page (`index.html`). The **REPLY** button in the pop-up sends an answer back; replies show under **Messages** on `admin.html`, and the owner also gets them in the same pop-up on their own account.

- API: `POST /api/admin/message`, `GET /api/admin/messages`, `GET /api/messages`, `POST /api/messages/read`, `POST /api/messages/reply`.
- Messages are clamped to 2000 characters. A message is marked read as soon as it is shown, so it pops up once.
- Threads are stored on the server only; no message text is kept in the progress document.

Upkeep from a terminal still uses an `ADMIN_TOKEN` secret; every request sends it as `X-Admin-Token`, and without the secret those routes answer 404.

```sh
curl -H "X-Admin-Token: $ADMIN_TOKEN" https://<api-host>/api/admin/users
curl -X POST -H "X-Admin-Token: $ADMIN_TOKEN" -H 'Content-Type: application/json' \
     -d '{"keep":["someone@example.com"]}' https://<api-host>/api/admin/prune
```

Local development: `cloud/test-api.mjs` runs a full pass (sign-up, verification, reset, progress, prune) against a local `wrangler dev`. Set `MAIL_DEV_ECHO=1` to get emailed links back in the JSON, and `MAIL_ENDPOINT` to point at a throwaway HTTP server instead of Resend.

### EDU mode
Three roles sit on top of the normal accounts, and the owner sets them in `admin.html`:

| Role | What it gets |
| --- | --- |
| Learner | the normal course: hearts, and the paywall after Unit 2 |
| Student | no heart limit, every unit free, and the lessons a teacher opens early |
| Teacher | the same free access, a class code and `teacher.html` |

- The owner changes an account's role in the **EDU role** column of `admin.html`, and picks the teacher for a student there.
- A kid joins a class by typing the teacher's six-character code on `account.html` (`POST /api/edu/join`).
- `teacher.html` lists that teacher's students with lessons finished, accuracy (best score per lesson), XP, streak and last activity. **UNLOCK** opens one lesson ahead of the course order for that student.
- Access is enforced on the server: a student's save cannot remove the free access or add an unlock, and only the student's own teacher (or the owner) can unlock a lesson.
- The course page reads `unlocked` and opens those nodes early; the rest keep the normal order.
- API: `POST /api/edu/join`, `GET /api/teacher/overview`, `POST /api/teacher/unlock`, `POST /api/teacher/code`, `POST /api/admin/role`.
- `cloud/test-edu.mjs` checks the whole flow against a local `wrangler dev` (owner, teacher, student, forged save, unlock, demotion).

### Several classes and a class leaderboard
A teacher account can hold up to 20 classes. Each one has its own name, join code, students and leaderboard.

- `teacher.html` has a class picker and a **NEW CLASS** button. The first class takes over the old single class code, so students who joined before keep working.
- **NEW CODE** changes the code of the class that is picked.
- With two or more classes, each student card has a class picker: the student moves to that class.
- **Class leaderboard** ranks the students of the picked class by XP, then by lessons finished; it shows accuracy too.
- API: `GET /api/teacher/classes`, `POST /api/teacher/classes`, `POST /api/teacher/classes/rename`, `POST /api/teacher/classes/move`, `GET /api/teacher/leaderboard?classId=…`.

### Assignments
A teacher gives a class a set of lessons to finish by a date. Each assignment belongs to one class; the students in that class see it on `account.html` and the teacher sees every student's progress on `teacher.html`.

- **Give one:** on `teacher.html`, type a title, optional instructions and optional due date, pick the lessons, then **GIVE ASSIGNMENT**.
- **Change one:** **EDIT** fills the form with the assignment's values; change them and press **SAVE CHANGES**. **CANCEL EDIT** leaves the form.
- **Student view:** the **Assignments** card on `account.html` shows the due date, the lessons, which ones are done and a progress bar. The card turns green when all lessons are done.
- **Note or link:** when every lesson is done, the student can add a short note (up to 300 characters) and a web link (up to 400 characters) and press **SAVE NOTE**. Only the server's check of the finished lessons allows this; a save with both fields empty clears the note.
- **Teacher view:** each assignment shows each student's done count, `DONE` / `IN PROGRESS` / `NOT STARTED`, and the student's note and link (a clickable web address) when they finished. **DELETE** removes the assignment and its notes for the whole class.
- Progress comes from the lessons the student finished in the normal course; the browser cannot mark an assignment done. Due dates end at 23:59 local time on the chosen day.
- API: `GET /api/teacher/assignments?classId=…`, `POST /api/teacher/assignments`, `POST /api/teacher/assignments/update`, `POST /api/teacher/assignments/delete`, `GET /api/assignments`, `POST /api/assignments/note`.
- Limits: title 80 characters, instructions 600 characters, 1–20 lessons per assignment, up to 200 assignments per class.

### Class announcements
A teacher posts a short message to one class. Every student in that class sees it in the **Class announcements** card on `account.html`, with the teacher's name and the date.

- On `teacher.html`, type the message (up to 300 characters) and press **POST ANNOUNCEMENT**. **DELETE** removes it for the whole class.
- API: `GET /api/teacher/announcements?classId=…`, `POST /api/teacher/announcements`, `POST /api/teacher/announcements/delete`, `GET /api/announcements`.
- Limit: up to 100 announcements per class; a student sees the newest 30.

### Certificates
A special award for one learner, made only from `admin.html` or `teacher.html`.

- **Owner:** the **CERT** button on an account's row in `admin.html` makes a certificate for that learner.
- **Teacher:** the **CERTIFICATE** button on a student card in `teacher.html` makes one for that student. It also shows the teacher's name.
- **The certificate** is on `certificate.html?id=…` and shows the learner's name, the CodeVent Labs logo and the header label `CodeVent Labs`, the date and the certificate ID. A teacher-made certificate also shows **Issued by teacher** with the teacher's name. **PRINT / SAVE AS PDF** prints only the certificate.
- **Learner view:** the **Your certificates** card on `account.html` lists the certificates made for the account, each with **VIEW / PRINT**.
- The server checks the right to issue: a teacher can only give one to a student in their own class, and the owner can give one to any account that is not the owner. The learner's name is copied when the certificate is made, so a later name change does not change an old certificate.
- API: `POST /api/teacher/certificate`, `POST /api/admin/certificate`, `GET /api/certificates`, `GET /api/certificate?id=…`.

### Export class progress (CSV)
**EXPORT CSV** on the Students card downloads one spreadsheet file for the selected class. Each row is one student: name, email, lessons finished, accuracy, XP, day streak, last active, assignments done, and the student's assignment notes and links.

### Live Quiz
A Kahoot-style class game. The teacher starts it from `teacher.html`; students open `live.html`, type the code and their name, and answer on their own device.

- **Ready-made quiz:** pick a unit (Units 1–6). The game takes every multiple-choice question of that unit's lessons.
- **Your own quiz:** write questions in the page, mark the right answer, then start.
- A correct answer gives 500 points plus up to 500 speed points. A wrong or late answer gives none.
- The host controls the pace: **START GAME**, **SHOW ANSWER**, **NEXT QUESTION**, **PLAY AGAIN**, **END**.
- Students poll the game once a second, so no extra service is needed; all state is in D1.
- API: `POST /api/live/create`, `GET /api/live/host`, `POST /api/live/control`, `POST /api/live/join`, `GET /api/live/state`, `POST /api/live/answer`.
- `cloud/test-classes-live.mjs` checks classes, the leaderboard and a whole live game against a local `wrangler dev`:
  `node cloud/test-classes-live.mjs` with `API=http://127.0.0.1:8787`.

## Deploy (GitHub Pages)
1. Settings → Pages → Source: `Deploy from a branch` → `main` / `(root)`.
2. Custom domain is set via `CNAME`; DNS record `CNAME courses.labs -> <username>.github.io`.
3. Enforce HTTPS once the certificate is issued.

## Roadmap
- Section 2: Units 2–3 lessons (Control Flow, Functions)
- Section 3: the other courses behind the course flags
