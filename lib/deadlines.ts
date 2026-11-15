import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { db, schema } from "./db";
import type { User } from "./auth";
import { getSnapshot } from "./snapshot";
import { cleanCourseTitle } from "./nexus-sync";
import { announcedDeadlines, upcomingExams } from "./key-dates";
import { addDaysISO, todayISO } from "./time";

export interface Deadline {
  id: string;
  title: string;
  course: string | null;
  /** ISO time it is due (own tasks: end of that day, India time) */
  dueAt: string;
  /** past the due time but Nexus still takes late work */
  late: boolean;
  /** an exam is a date to be ready for, not something to hand in */
  kind: "deadline" | "exam";
  /** the announcement or calendar gave a date but no time */
  noTime: boolean;
  source: "nexus" | "task" | "announcement" | "calendar";
  href: string;
}

/** How far ahead the Home page looks. */
export const DEADLINE_DAYS = 7;
/** Exams are shown further ahead: they need preparing for. */
export const EXAM_DAYS = 14;
/** Late work Nexus still accepts with no cut-off stays listed this long after its due date. */
const LATE_NO_CUTOFF_DAYS = 30;

/**
 * What this student has to hand in soon: their own Nexus assignments that are not submitted yet, and their own
 * tasks with a deadline, due within the next week. Late-allowed Nexus work stays listed until its cut-off.
 */
export async function upcomingDeadlines(user: User): Promise<Deadline[]> {
  const now = Date.now();
  const horizon = now + DEADLINE_DAYS * 86400e3;
  const out: Deadline[] = [];

  const snap = await getSnapshot(user.id);
  for (const u of snap?.unsubmitted ?? []) {
    if (!u.dueAt) continue;
    const due = Date.parse(u.dueAt);
    if (!due || due > horizon) continue;
    let late = false;
    if (due < now) {
      if (!u.allowLate) continue;
      // Nexus still takes it: keep it listed until the cut-off (or a month, when there is none)
      const cutoff = u.cutoffAt ? Date.parse(u.cutoffAt) : due + LATE_NO_CUTOFF_DAYS * 86400e3;
      if (cutoff < now) continue;
      late = true;
    }
    out.push({ id: `nx:${u.title}:${u.dueAt}`, title: u.title, course: u.course ? cleanCourseTitle(u.course) : null, dueAt: new Date(due).toISOString(), late, kind: "deadline", noTime: false, source: "nexus", href: "/insights" });
  }

  const today = todayISO();
  const tasks = await db
    .select({ id: schema.tasks.id, title: schema.tasks.title, deadline: schema.tasks.deadline, subject: schema.subjects.name })
    .from(schema.tasks)
    .leftJoin(schema.subjects, and(eq(schema.subjects.id, schema.tasks.subjectId), eq(schema.subjects.userId, user.id)))
    .where(and(eq(schema.tasks.userId, user.id), inArray(schema.tasks.status, ["NOT_STARTED", "IN_PROGRESS"]), gte(schema.tasks.deadline, today), lte(schema.tasks.deadline, addDaysISO(today, DEADLINE_DAYS))));
  // Nexus assignments are also copied into Tasks by sync; list each piece of work once, the Nexus row winning
  const fromNexus = new Set(out.map((d) => d.title.trim().toLowerCase()));
  for (const t of tasks) {
    if (!t.deadline || fromNexus.has(t.title.trim().toLowerCase())) continue;
    // a date-only deadline means the end of that day in India
    out.push({ id: `task:${t.id}`, title: t.title, course: t.subject ?? null, dueAt: new Date(`${t.deadline}T23:59:00+05:30`).toISOString(), late: false, kind: "deadline", noTime: false, source: "task", href: "/tasks" });
  }

  // deadlines and exams that staff only announced in text, and exams in the student's calendar
  for (const a of announcedDeadlines(snap, DEADLINE_DAYS)) {
    const dueAt = new Date(`${a.date}T${a.time ?? "23:59"}:00+05:30`).toISOString();
    if (Date.parse(dueAt) < now || fromNexus.has(a.title.trim().toLowerCase())) continue;
    out.push({ id: a.id, title: a.title, course: a.course, dueAt, late: false, kind: "deadline", noTime: !a.time, source: "announcement", href: "/notifications" });
  }
  for (const e of await upcomingExams(user.id, snap, EXAM_DAYS)) {
    const at = new Date(`${e.date}T${e.time ?? "09:00"}:00+05:30`).toISOString();
    if (e.time && Date.parse(at) < now) continue;
    out.push({ id: e.id, title: e.title, course: e.course, dueAt: at, late: false, kind: "exam", noTime: !e.time, source: e.from, href: e.from === "calendar" ? "/calendar" : "/notifications" });
  }

  return out.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}
