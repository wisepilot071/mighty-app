import { and, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "./db";
import { EXAM_TITLE } from "./announcement-facts";
import type { MesaSnapshot } from "./mesa";
import { cleanCourseTitle } from "./nexus-sync";
import { addDaysISO, todayISO } from "./time";

/** An exam the student has coming up, from an announcement or from their own calendar. */
export interface Exam {
  id: string;
  title: string;
  /** course name as Nexus or the announcement wrote it, or null for a cohort-wide exam ("Mid Term Exam") */
  course: string | null;
  date: string;
  time: string | null;
  from: "announcement" | "calendar";
}

/** A deadline stated in an announcement but not published as a Nexus assignment. */
export interface AnnouncedDeadline {
  id: string;
  title: string;
  course: string | null;
  date: string;
  time: string | null;
}

const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(" ").filter((w) => w.length >= 4));
const sameThing = (a: string, b: string) => {
  const wa = words(a);
  let shared = 0;
  for (const w of words(b)) if (wa.has(w)) shared++;
  return shared >= 2 || cleanCourseTitle(a).toLowerCase() === cleanCourseTitle(b).toLowerCase();
};

/** Exams from today to `days` ahead, soonest first, each listed once. */
export async function upcomingExams(userId: string, snap: MesaSnapshot | null, days = 21): Promise<Exam[]> {
  const today = todayISO();
  const until = addDaysISO(today, days);
  const out: Exam[] = [];
  for (const facts of Object.values(snap?.announcementFacts ?? {}))
    for (const f of facts)
      if (f.kind === "exam" && f.date >= today && f.date <= until)
        out.push({ id: `ann:${f.announcementId}:${f.date}:${f.title}`, title: f.title, course: f.course, date: f.date, time: f.time, from: "announcement" });

  const events = await db
    .select({ id: schema.calendarEvents.id, title: schema.calendarEvents.title, date: schema.calendarEvents.date, startTime: schema.calendarEvents.startTime })
    .from(schema.calendarEvents)
    .where(and(eq(schema.calendarEvents.userId, userId), eq(schema.calendarEvents.confirmed, true), gte(schema.calendarEvents.date, today), lte(schema.calendarEvents.date, until)));
  for (const e of events) {
    if (!EXAM_TITLE.test(e.title)) continue;
    if (out.some((x) => x.date === e.date && sameThing(x.title, e.title))) continue;
    out.push({ id: `cal:${e.id}`, title: cleanCourseTitle(e.title), course: null, date: e.date, time: e.startTime, from: "calendar" });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
}

/** Announced deadlines from today to `days` ahead that are not already a Nexus assignment the student can see. */
export function announcedDeadlines(snap: MesaSnapshot | null, days: number): AnnouncedDeadline[] {
  const today = todayISO();
  const until = addDaysISO(today, days);
  const out: AnnouncedDeadline[] = [];
  const nexus = snap?.unsubmitted ?? [];
  for (const facts of Object.values(snap?.announcementFacts ?? {}))
    for (const f of facts) {
      if (f.kind !== "deadline" || f.date < today || f.date > until) continue;
      if (nexus.some((u) => u.dueAt && u.dueAt.slice(0, 10) === f.date && sameThing(u.title, f.title))) continue;
      // several announcements often repeat one deadline: keep the first
      if (out.some((x) => x.date === f.date && sameThing(x.title, f.title))) continue;
      out.push({ id: `ann:${f.announcementId}:${f.date}:${f.title}`, title: f.title, course: f.course, date: f.date, time: f.time });
    }
  return out;
}
