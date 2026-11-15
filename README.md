# StudyNest

A personal study planner for Mesa students. A student pastes their own Nexus MCP token once; StudyNest reads **their** courses,
timetable, deadlines and marks and builds a planner that is private to them.

- Capacity-aware daily planner: free time after classes, protected breaks and a buffer.
- Subjects come from the student's own Nexus courses for the current term. The student chooses up to three **focus
  subjects** (scheduled first, with a practice task every day) and any that need **extra work** (boosted, every other day).
- Spaced-repetition memory, growth insights from marks and attendance, calendar screenshot import, and a Study Copilot.

## How students are kept apart

| Concern | How it is handled |
| --- | --- |
| Who you are | Nexus tells us (`get_me`) who a token belongs to. A profile opens only with a working token for that exact account. |
| Sessions | A random 256-bit value in an HttpOnly, SameSite=Lax (Secure in production) cookie. The database stores only its SHA-256. A profile name in a cookie is never trusted. |
| Every query | Filtered by the signed-in student's id. Ids from URLs and request bodies are looked up together with that id (`lib/access.ts`), so another student's record is a plain 404. |
| Nexus token | Encrypted with AES-256-GCM (`TOKEN_ENC_KEY`, never in the database), in its own table, never returned to the browser, never logged. |
| Deleting | Settings has "Delete my account and data". Every table cascades from `users`, so nothing is left behind. |
| Abuse | Rate limits on login, sync, chat and screenshot reading; request bodies are validated and bounded; cross-site POSTs are refused; strict security headers. |

`scripts/isolation-test.mjs` attacks a running copy as one student using another student's ids and forged cookies
(44 checks). Run it after any change to the API or the data layer:

```bash
PGLITE_DIR=/tmp/iso/db npx tsx scripts/isolation-seed.ts /tmp/iso/fx.json
PGLITE_DIR=/tmp/iso/db npx next dev -p 3100        # in another terminal
node scripts/isolation-test.mjs /tmp/iso/fx.json http://localhost:3100
```

## Running it

```bash
npm install
cp .env.example .env     # set TOKEN_ENC_KEY (see the file); leave DATABASE_URL empty locally
npm run dev
```

Without `DATABASE_URL` the app uses PGlite (a real Postgres running in-process, stored in `data/pglite`). In production
set `DATABASE_URL` to a pooled Postgres URL (Neon). The schema is applied automatically on first use.

To change the schema: edit `lib/db/schema.ts`, then `npm run db:ddl` (generates SQL and rebuilds `lib/db/ddl.ts`).

## Environment

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | Pooled Postgres URL. Empty locally. |
| `TOKEN_ENC_KEY` | 32 random bytes, base64. Losing it makes saved tokens unreadable (students just sign in again). |
| `GEMINI_API_KEY` | Study Copilot and calendar screenshot reading. |
| `MESA_MCP_URL` | Nexus MCP endpoint. |

## Signing in

First time: student ID (Mesa email or enrolment number), a password of the student's choice, and their Nexus MCP token. Nexus says who the token belongs to and the ID typed must be that same student. The token is then encrypted and kept, and is not asked for again: coming back takes the ID and password only (`/api/auth/login`). A forgotten password is reset by using First time again with the token, which also signs out other devices. Passwords are stored only as scrypt hashes (`lib/password.ts`); guesses are rate-limited per ID and per address, and a wrong ID gets the same answer as a wrong password.

## The planner

`/plan` shows each day hour by hour from 7 am to the student's end of day: classes, breaks and free hours (`lib/hourplan.ts`). A free hour can be planned two ways: the student writes it, or takes the suggestion. The suggestion shares the weekly study target between this term's subjects (more for focus subjects, for subjects with work due or classes this week, and for weak areas), places those hours in the free time with evenings preferred on class days, and never suggests a third hour in a row. Below it, the coming week shows hours per subject, suggested and planned. An assignment stops being planned once its day has gone: when late work is accepted with no cut-off, three days after the due date.

The home page shows Nexus notifications (refreshed in the background when the last sync is over three hours old), new class notes and study invites.

## Class notes

Every course in a student's current term gets notes for each recorded class, shown under **Notes** with a PDF to read in the page and download (one class, or a whole subject in one file).

How they are made:

1. A student's own Nexus token is used to read the **Class Recordings** of the courses they are enrolled in this term. Each recording is a YouTube link.
2. What was said in class comes from the cheapest source that works (`transcriptFor` in `lib/notes/pipeline.ts`): a transcript already saved, then YouTube's own captions (`lib/notes/transcript.ts`), then listening to the recording in 15-minute pieces (`lib/notes/video-transcript.ts`). YouTube refuses captions to cloud servers (Vercel and GitHub both get "Sign in to confirm you're not a bot"), so on the live site it is the listening path that runs. `scripts/notes-helper.ts` is a faster, cheaper route: run on any home or office connection, it fetches captions and sends them to the app (needs `STUDYNEST_URL` and `NOTES_HELPER_SECRET`). The course's Resources text from Nexus (outline, text notes, file names) is passed to the writer too.
   The captions are fetched (`lib/notes/transcript.ts`). A slide deck can be attached for a class (`lib/notes/deck.ts`); it is used for the exact spelling of terms and figures.
3. The notes are written (`lib/notes/generate.ts`), then scored (`lib/notes/quality.ts`). Below 80 they are rewritten with the reviewer's complaints; the best attempt is kept. Anything under 60 is never shown to students.
4. Notes are stored once per class and shared by everyone in the course. A student can open a class's notes only through a course they have.
5. A daily job (`vercel.json`, `/api/cron/notes`, protected by `CRON_SECRET`) looks for new recordings and writes what is waiting. Opening Notes does the same for that student's courses.

**The quality score (out of 100)** mixes checks that need no AI (figures and names in the notes were really said in class, every tenth of the class is represented, recurring figures are kept, sensible shape) with a separate reviewer that lists the class's own topics and marks each as covered, partly covered or missing. Grades: Excellent 85+, Good 75+, Fair 60+. See the top of `lib/notes/quality.ts`.

**Benchmark:** `scripts/notes-benchmark.ts` writes notes for a real recording and compares them with a hand-written reference (`benchmarks/gold/`, kept out of the repo). Results and what they showed are in `benchmarks/README.md`.

Decks: Nexus gives only the deck's file name, not its contents, so decks are attached by hand. For the live app: `node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/notes-deck-push.ts --course "Economics" --session "Session 1" "<deck.pdf>"` (for a local database use `scripts/notes-deck.ts`).

## Not included yet

Telegram alerts need a per-student link (a code the student sends to the bot) and a scheduled job; the old single-user
bot was removed rather than left able to message the wrong person. The two-person "Duo" page was removed too: it showed
one profile to another, which this design does not allow.

## Look and feel

StudyNest uses a warm cream, sunshine-yellow, ocean-blue and leaf-green palette (tokens at the top of `app/globals.css`),
the Nunito display font, chunky buttons (`.btn-chunky`) and thick-bordered cards (`.nest-card`). The mascot is Nesty the
owl, drawn in `components/Owl.tsx`. The app name lives in one place: `APP_NAME` and `MASCOT_NAME` in `components/Brand.tsx`
(plus the page title in `app/layout.tsx`).
