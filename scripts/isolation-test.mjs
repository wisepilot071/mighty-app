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
const { a, b } = fx;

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
  return { status: res.status, json, text };
}
const A = (m, p, body) => call(m, p, { cookie: a.cookie, body });
const B = (m, p, body) => call(m, p, { cookie: b.cookie, body });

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
