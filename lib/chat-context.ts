import { and, eq, gte, lte, ne } from "drizzle-orm";
import { db, schema } from "./db";
import { buildInsights } from "./insights";
import { getCandidateTasksForDate, getRevisionDueCount } from "./data";
import { scoreTask } from "./scheduler";
import { getSnapshot } from "./snapshot";
import { addDaysISO, istDate, istNow, istTime, todayISO, weekdayLabel } from "./time";

type UserRow = typeof schema.users.$inferSelect;

interface Ranked {
  type: "deadline" | "task" | "weak-area" | "revision";
  title: string;
  why: string;
  score: number;
}

/** Strips the automated "might be AI-written" banner some graders add; it's noise for study questions. */
const cleanFeedback = (f: string | null) =>
  f ? f.split("\n").filter((l) => !/AI help|written with AI/i.test(l)).join("\n").slice(0, 600) : null;

export async function buildChatContext(user: UserRow): Promise<string> {
  const today = todayISO();
  const snap = await getSnapshot(user.id);
  const insights = await buildInsights(user.id);

  // ── tasks
  const openTasks = await db
    .select({ t: schema.tasks, subject: schema.subjects.name })
    .from(schema.tasks)
    .leftJoin(schema.subjects, eq(schema.tasks.subjectId, schema.subjects.id))
    .where(and(eq(schema.tasks.userId, user.id), ne(schema.tasks.status, "COMPLETED"), ne(schema.tasks.status, "BLOCKED")));
  const doneToday = (
    await db
      .select({ id: schema.tasks.id })
      .from(schema.tasks)
      .where(and(eq(schema.tasks.userId, user.id), eq(schema.tasks.status, "COMPLETED"), eq(schema.tasks.scheduledDate, today)))
  ).length;

  // ── calendar (next 14 days)
  const events = await db
    .select()
    .from(schema.calendarEvents)
    .where(and(eq(schema.calendarEvents.userId, user.id), eq(schema.calendarEvents.confirmed, true), gte(schema.calendarEvents.date, today), lte(schema.calendarEvents.date, addDaysISO(today, 14))))
    .orderBy(schema.calendarEvents.date, schema.calendarEvents.startTime);

  // ── mastery
  const subjects = await db.select().from(schema.subjects).where(and(eq(schema.subjects.userId, user.id), eq(schema.subjects.archived, false)));
  const mastery = (
    await Promise.all(
      subjects.map(async (s) => {
        const topics = await db.select().from(schema.topics).where(eq(schema.topics.subjectId, s.id));
        const rated = topics.filter((t) => t.confidence != null);
        return {
          subject: s.name,
          topics: topics.length,
          done: topics.filter((t) => t.status === "COMPLETED").length,
          avgConfidence: rated.length ? Number((rated.reduce((a, t) => a + (t.confidence ?? 0), 0) / rated.length).toFixed(1)) : null,
          weakTopics: topics.filter((t) => (t.confidence ?? 5) <= 2 && t.confidence != null).map((t) => t.name),
        };
      })
    )
  ).filter((m) => m.topics > 0);
  const focus = {
    focusSubjects: subjects.filter((s) => s.priority === "P0").map((s) => s.name),
    needsExtraWork: subjects.filter((s) => s.priority === "P1").map((s) => s.name),
  };

  const revisionDue = await getRevisionDueCount(user.id, today);

  // ── a deterministic priority ranking, so "what should I do first?" has a defensible answer
  const ranked: Ranked[] = [];
  const now = Date.now();
  for (const u of snap?.unsubmitted ?? []) {
    if (!u.dueAt) continue;
    const hrs = (new Date(u.dueAt).getTime() - now) / 3600e3;
    if (hrs <= 0) continue;
    ranked.push({
      type: "deadline",
      title: `${u.title}${u.course ? ` (${u.course})` : ""}`,
      why: `not submitted, due ${istDate(u.dueAt)} ${istTime(u.dueAt)} IST (${hrs < 48 ? `${Math.round(hrs)}h` : `${Math.round(hrs / 24)}d`} left)`,
      score: hrs <= 24 ? 1000 : hrs <= 72 ? 600 : 300,
    });
  }
  for (const c of await getCandidateTasksForDate(user.id, today)) {
    const { score, reasons } = scoreTask(c, today);
    ranked.push({ type: c.isRevisionDue ? "revision" : "task", title: `${c.title}${c.subjectName ? ` (${c.subjectName})` : ""}`, why: reasons.join(", "), score });
  }
  for (const l of insights.lacking) {
    if (l.severity === "medium" || l.reason.startsWith("Not submitted")) continue;
    ranked.push({ type: "weak-area", title: `Study ${l.area}`, why: l.reason, score: l.severity === "critical" ? 500 : 250 });
  }
  ranked.sort((a, b) => b.score - a.score);

  const ctx = {
    mode: "live",
    now: `${weekdayLabel(istDate(new Date()))} ${istNow().replace("T", " ")} IST`,
    student: { name: user.name, nexusProfile: snap?.profile ?? "not synced yet" },
    studentPriorities: { ...focus, note: "The student chose these. Focus subjects are scheduled first; subjects that need extra work are boosted." },
    studyRules: { earliestStart: user.earliestStudyStart, dayEnds: user.dailyEndTime, protectedBreaks: user.protectedBreaks, bufferPercent: user.bufferPercent },
    priorityRanking: ranked.slice(0, 10).map((r, i) => ({ rank: i + 1, type: r.type, item: r.title, why: r.why })),
    tasksOpen: openTasks.slice(0, 30).map(({ t, subject }) => ({
      title: t.title, subject, priority: t.priority, minutes: t.estimatedMinutes, deadline: t.deadline, scheduled: t.scheduledDate ? `${t.scheduledDate} ${t.scheduledStart ?? ""}`.trim() : null, status: t.status,
    })),
    tasksDoneToday: doneToday,
    calendarNext14Days: events.map((e) => ({ date: e.date, day: weekdayLabel(e.date).slice(0, 3), time: `${e.startTime}-${e.endTime}`, title: e.title, location: e.location })),
    freeTimeNext7Days: insights.gaps.map((g) => ({ date: g.date, day: g.weekday.slice(0, 3), freeMinutes: g.freeMinutes, freeBlocks: g.blocks.map((b) => `${b.start}-${b.end}`) })),
    weakAreas: insights.lacking.map((l) => ({ area: l.area, severity: l.severity, reason: l.reason, evidence: l.evidence.slice(0, 3) })),
    subjectMastery: mastery,
    revisionTopicsDue: revisionDue,
    suggestedPractice: insights.practice.slice(0, 8).map((p) => ({ date: p.date, time: p.start, minutes: p.minutes, area: p.area, skill: p.skill })),
    mentors: {
      note: "Nexus does not expose mentor booking or availability. These are course instructors for the weakest areas, and mentor events that were announced.",
      instructors: insights.mentors.people.map((m) => ({ name: m.who, course: m.course, linkedin: m.linkedin, reasonToApproach: m.why })),
      announcedMentorEvents: insights.mentors.events,
    },
    nexus: snap
      ? {
          lastSynced: snap.syncedAt,
          courses: snap.courses.map((c) => ({ title: c.title, term: c.term, instructor: c.instructor, linkedin: c.instructorLinkedIn })),
          attendance: snap.attendance.map((a) => ({ course: a.course, percent: a.percentage, attended: `${a.attended}/${a.total}` })),
          marks: snap.grades.map((g) => ({ assessment: g.assignment, course: g.course, marks: g.marks, outOf: g.maxMarks, feedback: cleanFeedback(g.feedback) })),
          unsubmitted: snap.unsubmitted.map((u) => ({ title: u.title, course: u.course, due: u.dueAt ? `${istDate(u.dueAt)} ${istTime(u.dueAt)} IST` : "no due date", lateAllowed: u.allowLate })),
          recentAnnouncements: snap.announcements.slice(0, 15).map((a) => ({ title: a.title, posted: a.postedAt.slice(0, 10) })),
        }
      : "No Mesa data yet. The student can sync it from the Growth page.",
  };

  return JSON.stringify(ctx).slice(0, 60_000);
}
