import { and, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { getSnapshot } from "./snapshot";
import { cleanCourseTitle } from "./nexus-sync";
import { addDaysISO, todayISO } from "./time";

/** Turns a DB timestamp ("2026-10-16 14:02:11" UTC, or an ISO string) into a local YYYY-MM-DD. */
function localDate(ts: string): string {
  const d = new Date(ts.includes("T") ? ts : ts.replace(" ", "T") + "Z");
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export interface DayAgenda {
  events: { id: string; title: string; start: string; end: string; type: string }[];
  tasks: { id: string; title: string; start: string | null; status: string; priority: string; minutes: number; subject: string | null; color: string | null }[];
  studyMinutes: number;
}

export interface RadarAxis {
  label: string;
  value: number; // 0–100
  detail: string;
}

export interface DashboardData {
  week: { date: string; label: string; minutes: number; isToday: boolean }[];
  weekTotal: number;
  lastWeekTotal: number;
  streak: number;
  completedThisWeek: number;
  agenda: Record<string, DayAgenda>;
  radar: RadarAxis[] | null;
  focusSubject: { id: string; name: string; color: string; icon: string; done: number; total: number; current: string | null } | null;
}

/** Short axis label for the radar chart: "Operations and Supply Chain" -> "Ops&SC", "SQL" -> "SQL". */
function shortLabel(name: string): string {
  const words = name.split(/[\s&:/-]+/).filter(Boolean);
  if (name.length <= 8) return name;
  if (words.length === 1) return words[0].slice(0, 8);
  return words.slice(0, 3).map((w) => (w.length <= 3 || /\d/.test(w) ? w : w[0].toUpperCase())).join("").slice(0, 8);
}

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];

export async function getDashboardData(userId: string): Promise<DashboardData> {
  const today = todayISO();
  const windowStart = addDaysISO(today, -45);
  const windowEnd = addDaysISO(today, 45);

  // ── sessions → minutes per day
  // everything this page needs is asked for at the same time, not one after another
  const [sessions, events, tasks, snap, subjects] = await Promise.all([
    db
      .select()
      .from(schema.studySessions)
      .where(and(eq(schema.studySessions.userId, userId), eq(schema.studySessions.completionStatus, "COMPLETED"), gte(schema.studySessions.startedAt, windowStart))),
    db.select().from(schema.calendarEvents).where(and(eq(schema.calendarEvents.userId, userId), eq(schema.calendarEvents.confirmed, true), gte(schema.calendarEvents.date, windowStart))),
    db
      .select({ task: schema.tasks, subject: schema.subjects.name, color: schema.subjects.color })
      .from(schema.tasks)
      .leftJoin(schema.subjects, eq(schema.tasks.subjectId, schema.subjects.id))
      .where(and(eq(schema.tasks.userId, userId), gte(schema.tasks.scheduledDate, windowStart))),
    getSnapshot(userId),
    db.select().from(schema.subjects).where(and(eq(schema.subjects.userId, userId), eq(schema.subjects.archived, false))),
  ]);
  const allTopics = subjects.length ? await db.select().from(schema.topics).where(inArray(schema.topics.subjectId, subjects.map((s) => s.id))) : [];
  const minutesByDate = new Map<string, number>();
  const countByDate = new Map<string, number>();
  for (const s of sessions) {
    const d = localDate(s.startedAt);
    minutesByDate.set(d, (minutesByDate.get(d) ?? 0) + (s.actualMinutes ?? 0));
    countByDate.set(d, (countByDate.get(d) ?? 0) + 1);
  }

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysISO(today, i - 6);
    return { date, label: WEEKDAY[new Date(date + "T00:00:00").getDay()], minutes: minutesByDate.get(date) ?? 0, isToday: date === today };
  });
  const weekTotal = week.reduce((s, d) => s + d.minutes, 0);
  const lastWeekTotal = Array.from({ length: 7 }, (_, i) => minutesByDate.get(addDaysISO(today, i - 13)) ?? 0).reduce((a, b) => a + b, 0);
  const completedThisWeek = week.reduce((s, d) => s + (countByDate.get(d.date) ?? 0), 0);

  // streak: consecutive days with at least one finished session (today may still be empty)
  let streak = 0;
  let cursor = countByDate.has(today) ? today : addDaysISO(today, -1);
  while (countByDate.has(cursor)) {
    streak++;
    cursor = addDaysISO(cursor, -1);
  }

  // ── agenda for the calendar widget
  const agenda: Record<string, DayAgenda> = {};
  const day = (d: string) => (agenda[d] ??= { events: [], tasks: [], studyMinutes: minutesByDate.get(d) ?? 0 });

  for (const e of events) if (e.date <= windowEnd) day(e.date).events.push({ id: e.id, title: e.title, start: e.startTime, end: e.endTime, type: e.eventType });

  for (const { task, subject, color } of tasks) {
    if (!task.scheduledDate || task.scheduledDate > windowEnd) continue;
    day(task.scheduledDate).tasks.push({ id: task.id, title: task.title, start: task.scheduledStart, status: task.status, priority: task.priority, minutes: task.estimatedMinutes, subject, color });
  }
  for (const d of minutesByDate.keys()) day(d);
  for (const a of Object.values(agenda)) {
    a.events.sort((x, y) => x.start.localeCompare(y.start));
    a.tasks.sort((x, y) => (x.start ?? "99").localeCompare(y.start ?? "99"));
  }

  // ── radar: real marks from Mesa where we have them, topic confidence otherwise
  const axes = new Map<string, { value: number; detail: string }>();
  for (const g of snap?.grades ?? []) {
    if (!g.maxMarks) continue;
    const name = cleanCourseTitle(g.course);
    if (!subjects.some((x) => x.name === name)) continue;
    const pct = (g.marks / g.maxMarks) * 100;
    const prev = axes.get(name);
    axes.set(name, { value: prev ? (prev.value + pct) / 2 : pct, detail: `${Math.round(pct)}% on ${g.assignment}` });
  }
  let focusSubject: DashboardData["focusSubject"] = null;
  for (const s of subjects) {
    const topics = allTopics.filter((t) => t.subjectId === s.id);
    const rated = topics.filter((t) => t.confidence != null);
    if (!axes.has(s.name) && rated.length > 0) {
      const avg = rated.reduce((a, t) => a + (t.confidence ?? 0), 0) / rated.length;
      axes.set(s.name, { value: avg * 20, detail: `${avg.toFixed(1)}/5 confidence` });
    }
    if (topics.length > 0) {
      const done = topics.filter((t) => t.status === "COMPLETED").length;
      const current = topics.find((t) => t.status === "IN_PROGRESS")?.name ?? null;
      if (!focusSubject || (current && !focusSubject.current)) focusSubject = { id: s.id, name: s.name, color: s.color, icon: s.icon, done, total: topics.length, current };
    }
  }
  const radar = axes.size >= 3 ? [...axes.entries()].map(([name, v]) => ({ label: shortLabel(name), value: Math.max(6, Math.min(100, v.value)), detail: `${name}: ${v.detail}` })) : null;

  return { week, weekTotal, lastWeekTotal, streak, completedThisWeek, agenda, radar, focusSubject };
}
