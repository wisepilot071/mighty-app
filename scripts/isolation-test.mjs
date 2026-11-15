// Attacks the running app as student A, using student B's ids, forged cookies and hostile input.
// Every attempt must be refused, and B's data must be unchanged afterwards.
//
//   node scripts/isolation-test.mjs <fixture.json> [baseUrl]
import fs from "fs";

const fx = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const BASE = process.argv[3] ?? "http://localhost:3100";
// Production uses the __Host- cookie name; a protected preview needs the bypass header.
const COOKIE = process.env.COOKIE_NAME ?? "mighty_session";
const BYPASS = process.env.BYPASS ? { "x-vercel-protection-bypass": process.env.BYPASS } : {};
const { a, b, c, d } = fx;

let failed = 0;
let passed = 0;
const check = (name, ok, detail = "") => {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `   <- ${detail}`}`);
};

async function call(method, path, { cookie, body, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    redirect: "manual",
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(method !== "GET" ? { Origin: BASE } : {}), ...(cookie ? { Cookie: `${COOKIE}=${cookie}` } : {}), ...BYPASS, ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text, type: res.headers.get("content-type") ?? "" };
}
const A = (m, p, body) => call(m, p, { cookie: a.cookie, body });
const B = (m, p, body) => call(m, p, { cookie: b.cookie, body });
const C = (m, p, body) => call(m, p, { cookie: c.cookie, body });
const D = (m, p, body) => call(m, p, { cookie: d.cookie, body });

// ── positive controls: each student can use their own data
let r = await A("GET", `/api/subjects/${a.subjectId}`);
check("A can read A's own subject", r.status === 200 && r.json?.subject?.id === a.subjectId, r.status);
r = await B("GET", `/api/subjects/${b.subjectId}`);
check("B can read B's own subject", r.status === 200, r.status);

// ── reading someone else's records
for (const [what, path] of [
  ["subject", `/api/subjects/${b.subjectId}`],
  ["subject's topics", `/api/subjects/${b.subjectId}/topics`],
]) {
  r = await A("GET", path);
  check(`A cannot read B's ${what}`, r.status === 404 && !r.text.includes(b.subjectName), `${r.status} ${r.text.slice(0, 80)}`);
}
r = await call("GET", `/subjects/${b.subjectId}`, { cookie: a.cookie });
check("A cannot open B's subject page (shows \"not found\", leaks nothing)", !/B secret (subject|topic|task)/.test(r.text) && /NEXT_HTTP_ERROR_FALLBACK;404|could not be found/i.test(r.text), r.status);

// ── lists never contain the other student's rows
for (const path of ["/api/subjects", "/api/tasks", "/api/calendar/events?from=2099-01-01&to=2099-01-02&includeUnconfirmed=true"]) {
  r = await A("GET", path);
  check(`A's ${path.split("?")[0]} has no B data`, r.status === 200 && !r.text.includes("B secret") && !r.text.includes(b.taskId) && !r.text.includes(b.eventId), r.status);
}

// ── changing someone else's records
r = await A("PATCH", `/api/subjects/${b.subjectId}`, { name: "hacked", priority: "P0" });
check("A cannot edit B's subject", r.status === 404, r.status);
r = await A("POST", `/api/subjects/${b.subjectId}/topics`, { name: "planted topic" });
check("A cannot add a topic to B's subject", r.status === 404, r.status);
r = await A("PATCH", `/api/topics/${b.topicId}`, { name: "hacked", confidence: 1 });
check("A cannot rate or rename B's topic", r.status === 404, r.status);
r = await A("PATCH", `/api/tasks/${b.taskId}`, { title: "hacked", status: "COMPLETED" });
check("A cannot edit or complete B's task", r.status === 404, r.status);
r = await A("DELETE", `/api/tasks/${b.taskId}`);
check("A cannot delete B's task", r.status === 404, r.status);
r = await A("POST", `/api/tasks/${b.taskId}/breakdown`, { steps: [{ title: "x", taskType: "PRACTICE", estimatedMinutes: 10 }] });
check("A cannot split B's task", r.status === 404, r.status);
r = await A("POST", "/api/tasks", { title: "attach to B", subjectId: b.subjectId });
check("A cannot create a task inside B's subject", r.status === 404, r.status);
r = await A("POST", "/api/tasks", { title: "attach to B topic", topicId: b.topicId });
check("A cannot create a task on B's topic", r.status === 404, r.status);
r = await A("PATCH", `/api/calendar/events/${b.eventId}`, { title: "hacked", confirmed: true });
check("A cannot edit B's calendar event", r.status === 404, r.status);
r = await A("DELETE", `/api/calendar/events/${b.eventId}`);
check("A cannot delete B's calendar event", r.status === 404, r.status);
r = await A("POST", "/api/calendar/confirm", { events: [{ id: b.eventId, date: "2099-02-02", title: "hacked", startTime: "01:00", endTime: "02:00", eventType: "CLASS" }] });
check("A cannot confirm/overwrite B's event", r.status === 200 && r.json?.confirmed === 0, JSON.stringify(r.json));
r = await A("POST", "/api/plan/today", { date: "2099-01-01", scheduled: [{ taskId: b.taskId, start: "10:00", end: "11:00" }] });
check("A cannot schedule B's task", r.status === 200 && r.json?.accepted === 0, JSON.stringify(r.json));
r = await A("POST", "/api/plan/reorder", { date: "2099-01-01", orderedTaskIds: [b.taskId] });
check("A's reorder ignores B's task", r.status === 200, r.status);
r = await A("POST", "/api/onboarding", { priorities: { [b.subjectId]: "P0" } });
check("A cannot set priority on B's subject (onboarding)", r.status === 404, r.status);

// ── B's data must be exactly as it was
r = await B("GET", `/api/subjects/${b.subjectId}`);
check("B's subject is unchanged", r.json?.subject?.name === b.subjectName && r.json?.subject?.priority === "P2" && r.json?.topics?.length === 1, JSON.stringify(r.json?.subject));
r = await B("GET", "/api/tasks");
const bTask = r.json?.tasks?.find((t) => t.task.id === b.taskId);
check("B's task is unchanged and still there", !!bTask && bTask.task.title === b.taskTitle && bTask.task.status === "NOT_STARTED" && !bTask.task.scheduledDate, JSON.stringify(bTask?.task));
r = await B("GET", "/api/calendar/events?from=2099-01-01&to=2099-12-31&includeUnconfirmed=true");
const bEvent = r.json?.events?.find((e) => e.id === b.eventId);
check("B's event is unchanged and still unconfirmed", !!bEvent && bEvent.title === "B secret event" && bEvent.confirmed === false && bEvent.date === "2099-01-01", JSON.stringify(bEvent));

// ── forged or stolen identities
r = await call("GET", "/api/settings", { cookie: "x".repeat(43) });
check("a made-up session cookie is rejected", r.status === 401, r.status);
r = await call("GET", "/api/settings", { headers: { Cookie: `duo_user=${b.slug}` } });
check("the old 'duo_user=<slug>' cookie no longer works", r.status === 401, r.status);
r = await call("GET", "/api/settings", { cookie: b.slug });
check("B's public slug is not a login", r.status === 401, r.status);
r = await call("GET", "/api/settings", { cookie: b.sessionHash });
check("B's stored session hash is not a login (database leak is not a login)", r.status === 401, r.status);
r = await call("GET", "/api/settings", { cookie: a.expiredCookie });
check("an expired session is rejected", r.status === 401, r.status);
r = await call("GET", "/api/settings");
check("no cookie is rejected", r.status === 401, r.status);
r = await call("GET", "/api/settings", { cookie: a.cookie, headers: { "X-User": b.slug, "X-User-Id": b.id } });
check("identity headers are ignored", r.status === 200 && r.json?.user?.slug === a.slug, JSON.stringify(r.json?.user?.slug));
r = await A("GET", "/api/settings");
check("settings never expose a token or the user id", r.status === 200 && !/token|"id"/i.test(r.text), r.text.slice(0, 120));

// ── cross-site and hostile input
r = await call("POST", "/api/tasks", { cookie: a.cookie, body: { title: "csrf" }, headers: { Origin: "https://evil.example" } });
check("a cross-site POST is blocked", r.status === 403, r.status);
r = await A("PATCH", `/api/tasks/${a.taskId}`, { priority: "P9" });
check("an invalid priority is rejected", r.status === 400, r.status);
r = await A("PATCH", `/api/tasks/${a.taskId}`, { title: "x".repeat(5000) });
check("an oversized title is rejected", r.status === 400, r.status);
r = await A("PATCH", `/api/tasks/${a.taskId}`, { userId: b.id, subjectId: b.subjectId, title: "mass assignment" });
const mine = await A("GET", "/api/tasks");
const aTask = mine.json?.tasks?.find((t) => t.task.id === a.taskId);
check("extra fields (userId, subjectId) are dropped, not applied", r.status === 200 && aTask?.task.userId === a.id && aTask?.task.subjectId === a.subjectId, JSON.stringify(aTask?.task));
r = await A("PATCH", `/api/subjects/${a.subjectId}`, { color: "javascript:alert(1)" });
check("an invalid colour is rejected", r.status === 400, r.status);
r = await A("POST", "/api/profile/avatar", { dataUrl: "data:text/html;base64,PHNjcmlwdD4=" });
check("a non-image avatar is rejected", r.status === 400, r.status);

// ── brute force on the login endpoint
let limited = false;
for (let i = 0; i < (process.env.SKIP_RATELIMIT ? 0 : 16); i++) {
  const x = await call("POST", "/api/auth/connect", { body: { token: `notatoken-${"z".repeat(24)}${i}` }, headers: { "X-Forwarded-For": "203.0.113.9" } });
  if (x.status === 429) { limited = true; break; }
}
if (!process.env.SKIP_RATELIMIT) check("repeated login attempts are rate limited", limited);

// ── study together: the only place students see each other, and only as a name
for (const who of [A, B, C, D]) await who("POST", "/api/presence");
const nameOf = (x) => "Student " + x.subjectName[0];
const SAFE_KEYS = ["handle", "name", "online", "state"].sort().join(",");
const keysOk = (people) => people.every((p) => Object.keys(p).sort().join(",") === SAFE_KEYS);

r = await A("GET", "/api/together");
const names = (r.json?.online ?? []).map((p) => p.name);
check("'on StudyNest now' lists the other visible students", names.includes(nameOf(b)) && names.includes(nameOf(d)), JSON.stringify(names));
check("...but never a student who hid themselves, nor yourself", !names.includes(nameOf(c)) && !names.includes(nameOf(a)), JSON.stringify(names));
check("...and shows only handle, name, online and state", keysOk(r.json?.online ?? []), JSON.stringify(r.json?.online?.[0]));
check("the page data leaks no id, email, enrolment number or course data", !/ISOTEST|enrol|email|program|secret subject|secret task|"id":"|userId/i.test(JSON.stringify(r.json?.online ?? [])), JSON.stringify(r.json?.online ?? []).slice(0, 160));

r = await A("GET", "/api/together/search?q=Student");
const found = (r.json?.people ?? []).map((p) => p.name);
check("search finds visible students by name", found.includes(nameOf(b)) && found.includes(nameOf(d)), JSON.stringify(found));
check("search never returns a hidden student or yourself", !found.includes(nameOf(c)) && !found.includes(nameOf(a)), JSON.stringify(found));
check("search results carry only handle, name, online and state", keysOk(r.json?.people ?? []));
r = await A("GET", "/api/together/search?q=C");
check("a one-letter search returns nothing", r.status === 200 && (r.json?.people ?? []).length === 0, JSON.stringify(r.json));
r = await A("GET", "/api/together/search?q=%25%25");
check("wildcards in a search match nothing instead of everyone", r.status === 200 && (r.json?.people ?? []).length === 0, JSON.stringify(r.json));

const handles = { b: null, c: null, d: null };
r = await B("GET", "/api/together/search?q=Student%20D");
handles.d = r.json?.people?.find((p) => p.name === nameOf(d))?.handle;
r = await D("GET", "/api/together/search?q=Student%20B");
handles.b = r.json?.people?.find((p) => p.name === nameOf(b))?.handle;
handles.c = c.slug; // a hidden student's handle, as if someone had somehow learnt it

r = await A("POST", "/api/together/invite", { handle: handles.c });
check("cannot invite a student who is hidden, even knowing their handle", r.status === 404, r.status);
r = await A("POST", "/api/together/invite", { handle: a.slug });
check("cannot invite yourself", r.status === 404 || r.status === 400, r.status);
r = await A("POST", "/api/together/invite", { handle: "s-does-not-exist-123" });
check("an unknown handle looks the same as a hidden one", r.status === 404, r.status);
r = await A("POST", "/api/together/invite", { handle: "x" });
check("a malformed handle is rejected", r.status === 400, r.status);

r = await A("POST", "/api/together/invite", { handle: handles.b ?? b.slug });
check("A can invite visible student B", r.status === 200 && r.json?.accepted === false, JSON.stringify(r.json));
r = await A("POST", "/api/together/invite", { handle: handles.b ?? b.slug });
check("a second invite to the same person is refused", r.status === 409, r.status);

r = await B("GET", "/api/together");
const incoming = r.json?.incoming?.[0];
check("B sees A's invite, by name only", incoming?.name === nameOf(a) && Object.keys(incoming ?? {}).sort().join(",") === "handle,linkId,name,online", JSON.stringify(incoming));
const linkId = incoming?.linkId;

r = await A("POST", "/api/together/links/" + linkId, { action: "accept" });
check("the person who sent an invite cannot accept it themselves", r.status === 404, r.status);
r = await D("POST", "/api/together/links/" + linkId, { action: "accept" });
check("a stranger cannot accept someone else's invite", r.status === 404, r.status);
r = await D("DELETE", "/api/together/links/" + linkId);
check("a stranger cannot cancel someone else's invite", r.status === 404, r.status);
r = await B("DELETE", "/api/together/links/" + linkId);
check("the person invited must answer an invite, not delete it", r.status === 400, r.status);
r = await D("GET", "/api/together");
check("a stranger sees nothing of A and B's invite", !JSON.stringify(r.json).includes(nameOf(a)) || (r.json?.online ?? []).every((p) => p.state === "none" || p.name !== nameOf(a)), JSON.stringify({ in: r.json?.incoming, out: r.json?.outgoing }));
r = await D("POST", "/api/together/links/not-a-real-link-id", { action: "accept" });
check("a made-up link id is just not found", r.status === 404, r.status);

r = await B("POST", "/api/together/links/" + linkId, { action: "accept" });
check("B can accept the invite", r.status === 200, r.status);
r = await A("GET", "/api/together");
check("A and B are now study buddies", r.json?.buddies?.some((x) => x.name === nameOf(b)), JSON.stringify(r.json?.buddies));

r = await D("POST", "/api/together/session", { linkId, focusMinutes: 25 });
check("a stranger cannot start a session on someone else's link", r.status === 404, r.status);
r = await A("POST", "/api/together/session", { linkId, focusMinutes: 7 });
check("an invalid focus length is rejected", r.status === 400, r.status);
r = await A("POST", "/api/together/session", { linkId, focusMinutes: 25 });
check("A can start a shared session", r.status === 200 && !!r.json?.sessionId, JSON.stringify(r.json));
const sessionId = r.json?.sessionId;
r = await A("POST", "/api/together/session", { linkId, focusMinutes: 25 });
check("only one shared session can run at a time", r.status === 409, r.status);
r = await D("POST", "/api/together/session/" + sessionId, { action: "join" });
check("a stranger cannot join someone else's session", r.status === 404, r.status);
r = await D("POST", "/api/together/session/" + sessionId, { action: "end" });
check("a stranger cannot end someone else's session", r.status === 404, r.status);
r = await D("GET", "/api/together");
check("a stranger's page shows no session", r.json?.session === null, JSON.stringify(r.json?.session));
r = await B("GET", "/api/together");
check("B sees A's running session with A's name", r.json?.session?.buddyName === nameOf(a) && r.json?.session?.iJoined === false, JSON.stringify(r.json?.session));
r = await B("POST", "/api/together/session/" + sessionId, { action: "join" });
check("B can join the session", r.status === 200, r.status);
r = await A("GET", "/api/together");
check("A sees B has joined", r.json?.session?.buddyJoined === true, JSON.stringify(r.json?.session));
r = await B("POST", "/api/together/session/" + sessionId, { action: "end" });
check("either buddy can end the session", r.status === 200, r.status);
r = await A("POST", "/api/together/session/" + sessionId, { action: "end" });
check("an ended session cannot be ended again", r.status === 409, r.status);

r = await B("PATCH", "/api/settings", { showInDirectory: false });
check("B can hide themselves from classmates", r.status === 200 && r.json?.user?.showInDirectory === false, r.status);
r = await D("GET", "/api/together/search?q=Student%20B");
check("once hidden, B no longer appears in search", (r.json?.people ?? []).every((p) => p.name !== nameOf(b)), JSON.stringify(r.json));
r = await D("POST", "/api/together/invite", { handle: handles.b ?? b.slug });
check("once hidden, B can no longer be invited by a stranger", r.status === 404, r.status);
r = await A("GET", "/api/together");
check("...but A, already a buddy, still sees B as a buddy", r.json?.buddies?.some((x) => x.name === nameOf(b)), JSON.stringify(r.json?.buddies));

let tooMany = false;
for (let i = 0; i < 26; i++) {
  const x = await A("POST", "/api/together/invite", { handle: handles.d ?? d.slug });
  if (x.status === 429) { tooMany = true; break; }
}
check("sending invites is rate limited", tooMany);

// ── class notes: shared by the class, but only reachable through a course the student has
const nobody = (m, p) => call(m, p, {});
r = await A("GET", `/api/notes/${a.noteId}/pdf`);
check("A can download the PDF of notes for A's own course", r.status === 200 && r.type.includes("application/pdf") && r.text.startsWith("%PDF"), `${r.status} ${r.type}`);
r = await B("GET", `/api/notes/${a.noteId}/pdf`);
check("B cannot download the PDF of notes for a course B doesn't have", r.status === 404, r.status);
r = await D("GET", `/api/notes/${a.noteId}/pdf`);
check("another student cannot either", r.status === 404, r.status);
r = await nobody("GET", `/api/notes/${a.noteId}/pdf`);
check("nobody signed out can download notes", r.status === 401, r.status);
r = await B("GET", `/api/notes/${b.noteId}/pdf`);
check("B can download the PDF of B's own course notes", r.status === 200 && r.type.includes("application/pdf"), r.status);
r = await A("GET", `/api/notes/course/${a.courseId}/pdf`);
check("A can download the whole-course PDF for A's own course", r.status === 200 && r.text.startsWith("%PDF"), r.status);
r = await B("GET", `/api/notes/course/${a.courseId}/pdf`);
check("B cannot download a course PDF for a course B doesn't have", r.status === 404, r.status);
r = await A("GET", "/api/notes/not-an-id/pdf");
check("a made-up note id is just not found", r.status === 404, r.status);

r = await A("GET", "/notes");
check("A's Notes page lists A's course", r.status === 200 && r.text.includes("A notes course"), r.status);
r = await B("GET", "/notes");
check("B's Notes page does not list A's course", r.status === 200 && !r.text.includes("A notes course") && r.text.includes("B notes course"), r.status);
r = await A("GET", `/notes/${a.courseId}/${a.noteId}`);
check("A can read A's class notes", r.status === 200 && r.text.includes("A class title"), r.status);
r = await B("GET", `/notes/${a.courseId}/${a.noteId}`);
check("B cannot read the notes of a course B doesn't have", !r.text.includes("A class title") && !r.text.includes("A point made in class"), r.status);
r = await A("GET", `/notes/${b.courseId}/${a.noteId}`);
check("a note can't be opened through the wrong course", !r.text.includes("A class title"), r.status);
r = await B("GET", `/notes/${a.courseId}`);
check("B cannot list sessions for a course B doesn't have", !r.text.includes("Session 1"), r.status);

r = await nobody("GET", "/api/cron/notes");
check("the daily job refuses callers without the secret", r.status === 401, r.status);
r = await call("GET", "/api/cron/notes", { headers: { Authorization: "Bearer not-the-secret" } });
check("...and callers with a wrong one", r.status === 401, r.status);
r = await nobody("POST", "/api/notes/refresh");
check("looking for new classes needs a signed-in student", r.status === 401, r.status);

// ── coming back with an ID and a password (no token)
const login = (id, password) => call("POST", "/api/auth/login", { body: { id, password } });
r = await login(a.email, a.password);
check("A can log in with A's ID and password", r.status === 200 && r.json?.ok === true, r.status);
r = await login(a.email.toUpperCase(), a.password);
check("the ID is not case sensitive", r.status === 200, r.status);
r = await login(a.email, b.password);
check("B's password does not open A's account", r.status === 401, r.status);
const wrong = await login(a.email, "definitely-not-it");
const unknown = await login("nobody_here@test.local", "definitely-not-it");
check("a wrong password and an unknown ID get the same answer", wrong.status === 401 && unknown.status === 401 && wrong.json?.error === unknown.json?.error, `${wrong.status}/${unknown.status}`);
r = await login(a.email, "");
check("an empty password is rejected", r.status === 400, r.status);
r = await call("POST", "/api/auth/connect", { body: { id: a.email, password: "a-new-password-1", token: "x".repeat(40) } });
check("a password cannot be reset without a token Nexus accepts", r.status === 401 || r.status === 502, r.status);
r = await login(a.email, a.password);
check("...and A's password still works afterwards", r.status === 200, r.status);
let locked = false;
for (let i = 0; i < 12; i++) {
  const x = await login(d.email, "guess-number-" + i);
  if (x.status === 429) { locked = true; break; }
}
check("guessing passwords for one ID gets locked out", locked);

// ── the hour plan is private and only takes the student's own subjects
const planDay = new Date(Date.now() + 5.5 * 3600e3 + 86400e3).toISOString().slice(0, 10); // tomorrow, India time
r = await A("PUT", "/api/plan/hours", { date: planDay, start: "10:00", subjectId: a.subjectId, note: "A private plan" });
check("A can plan one of A's own hours", r.status === 200, r.status);
r = await A("PUT", "/api/plan/hours", { date: planDay, start: "11:00", subjectId: b.subjectId, note: "using B's subject" });
check("A cannot plan with B's subject", r.status === 404, r.status);
r = await A("PUT", "/api/plan/hours", { date: planDay, start: "10:30", note: "half past" });
check("only whole clock hours can be planned", r.status === 400, r.status);
r = await A("PUT", "/api/plan/hours", { date: "2020-01-01", start: "10:00", note: "long ago" });
check("a day in the past cannot be planned", r.status === 400, r.status);
r = await B("GET", "/plan");
check("B's Plan page shows nothing of A's plan", r.status === 200 && !r.text.includes("A private plan"), r.status);
r = await A("GET", "/plan");
check("A's Plan page shows A's own plan", r.status === 200 && r.text.includes("A private plan"), r.status);
r = await B("DELETE", "/api/plan/hours", { date: planDay });
r = await A("GET", "/plan");
check("B clearing B's day does not touch A's plan", r.text.includes("A private plan"), r.status);
r = await call("PUT", "/api/plan/hours", { body: { date: planDay, start: "10:00", note: "x" } });
check("nobody signed out can write a plan", r.status === 401, r.status);

// ── the caption helper's door is shut without the secret
r = await call("GET", "/api/cron/transcripts", {});
check("the list of classes without a transcript needs the secret", r.status === 401, r.status);
r = await call("POST", "/api/cron/transcripts", { body: { id: a.noteId, durationSec: 600, cues: [] }, headers: { Authorization: "Bearer wrong" } });
check("a transcript cannot be pushed with a wrong secret", r.status === 401, r.status);

// ── phone calendar links: a secret per student, opening only that student's schedule
r = await call("POST", "/api/calendar/feed", {});
check("nobody signed out can make a calendar link", r.status === 401, r.status);
r = await A("POST", "/api/calendar/feed");
const aFeed = r.json?.url ?? "";
check("A can make A's calendar link", r.status === 200 && /\/api\/ical\/[A-Za-z0-9_-]{43}\.ics$/.test(aFeed), `${r.status} ${aFeed}`);
r = await B("POST", "/api/calendar/feed");
const bFeed = r.json?.url ?? "";
const feedPath = (u) => u.replace(/^https?:\/\/[^/]+/, "");
r = await call("GET", feedPath(aFeed));
check("A's calendar link opens without a cookie, as a calendar", r.status === 200 && r.type.startsWith("text/calendar") && r.text.startsWith("BEGIN:VCALENDAR"), `${r.status} ${r.type}`);
check("A's calendar holds A's own plan", r.text.includes("A private plan"), r.text.slice(0, 120));
check("A's calendar holds nothing of B's", !r.text.includes("B secret") && !r.text.includes(b.taskId), "leak");
r = await call("GET", feedPath(bFeed));
check("B's calendar holds nothing of A's", r.status === 200 && !r.text.includes("A private plan"), r.status);
const forged = feedPath(aFeed).replace(/([A-Za-z0-9_-])\.ics$/, (m, ch) => `${ch === "A" ? "B" : "A"}.ics`);
r = await call("GET", forged);
check("a guessed or altered calendar link opens nothing", r.status === 404 && !r.text.includes("BEGIN:VCALENDAR"), r.status);
r = await call("GET", "/api/ical/not-a-real-link.ics");
check("a junk calendar link opens nothing", r.status === 404, r.status);
r = await A("GET", "/api/calendar/feed");
check("Settings shows A the same link again", r.status === 200 && r.json?.url === aFeed, r.json?.url);
r = await A("POST", "/api/calendar/feed");
const aFeed2 = r.json?.url ?? "";
r = await call("GET", feedPath(aFeed));
check("a replaced calendar link stops working at once", r.status === 404 && aFeed2 !== aFeed, r.status);
r = await A("DELETE", "/api/calendar/feed");
r = await call("GET", feedPath(aFeed2));
check("turning calendar sync off kills the link", r.status === 404, r.status);
r = await B("GET", "/api/calendar/feed");
check("A turning sync off leaves B's link alone", r.json?.url === bFeed, r.json?.url);

// ── notifications
r = await call("POST", "/api/notifications/seen", {});
check("nobody signed out can mark notifications seen", r.status === 401, r.status);
r = await A("POST", "/api/notifications/seen");
check("A can mark A's notifications seen", r.status === 200, r.status);
r = await A("GET", "/notifications");
check("A's notifications page shows nothing of B's", r.status === 200 && !r.text.includes("B secret"), r.status);

// ── deleting an account erases it and leaves everyone else alone
r = await B("DELETE", "/api/account", { confirm: "no" });
check("account deletion needs the confirmation word", r.status === 400, r.status);
r = await B("DELETE", "/api/account", { confirm: "DELETE" });
check("B can delete B's own account", r.status === 200, r.status);
r = await B("GET", "/api/settings");
check("B's session is dead after deletion", r.status === 401, r.status);
r = await A("GET", `/api/subjects/${a.subjectId}`);
check("A is unaffected by B's deletion", r.status === 200, r.status);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
