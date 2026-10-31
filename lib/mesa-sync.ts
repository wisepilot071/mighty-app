import { and, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { mesaCall, type MesaSnapshot, type MesaSchedule, type MesaAssignments, type MesaAttendance, type MesaGrades, type MesaCourses, type MesaAnnouncements, type MesaMe } from "./mesa";
import { kvSet } from "./kv";

const IST_MS = 5.5 * 3600e3;
export const istDate = (d: Date | string) => new Date(new Date(d).getTime() + IST_MS).toISOString().slice(0, 10);
export const istTime = (d: Date | string) => new Date(new Date(d).getTime() + IST_MS).toISOString().slice(11, 16);
export const istNow = () => new Date(Date.now() + IST_MS).toISOString().slice(0, 16); // "YYYY-MM-DDTHH:mm" in IST

// Each Mesa course maps to one planner subject. Term 2 courses get the Term 2 subjects; Term 1 courses keep their
// own, so (for example) Pranjal's Term 1 Business Frameworks never counts toward First Principles Lab.
const SUBJECT_KEYWORDS: [RegExp, string][] = [
  [/operations|supply chain|\bops\b/i, "Operations & Supply Chain"],
  [/data|sql/i, "Data"],
  [/first principles/i, "First Principles Lab"],
  [/communication|personal branding/i, "Power of Communication"],
  [/b2b/i, "B2B Sales"],
  [/selling/i, "The Art of Selling"],
  [/metrics|mindset/i, "Business Metrics & Mindset"],
  [/economics/i, "Economics"],
  [/^growth\b/i, "Growth"],
  [/entrepreneur|business sprint|idea lab/i, "Entrepreneurship"],
  [/framework|reader|marketing/i, "Business Framework"],
  [/\bai\b|ai /i, "AI & Its Applications"],
  [/finance/i, "Finance"],
];

export function subjectNameForCourse(course: string | null): string | null {
  if (!course) return null;
  return SUBJECT_KEYWORDS.find(([re]) => re.test(course))?.[1] ?? null;
}

export async function syncMesa(userId: string) {
  const now = new Date();
  const to = new Date(now.getTime() + 56 * 86400e3); // Term 2 runs to 19 Dec
  const iso = (d: Date) => `${istDate(d)}T00:00:00+05:30`;

  const [me, schedule, assignments, attendance, grades, courses, ann] = await Promise.all([
    mesaCall<MesaMe>("get_me"),
    mesaCall<MesaSchedule>("get_schedule", { from: iso(now), to: iso(to) }),
    mesaCall<MesaAssignments>("list_assignments", { status: "all" }),
    mesaCall<MesaAttendance>("get_attendance_summary"),
    mesaCall<MesaGrades>("get_grades"),
    mesaCall<MesaCourses>("list_courses"),
    mesaCall<MesaAnnouncements>("list_announcements", { sinceDays: 45 }),
  ]);

  // 1. Calendar: replace upcoming Mesa-sourced events with the fresh schedule.
  const today = istDate(now);
  const nowIST = istNow();
  const existing = db.select().from(schema.calendarEvents).where(and(eq(schema.calendarEvents.userId, userId), eq(schema.calendarEvents.source, "MESA"))).all();
  for (const e of existing) if (e.date >= today) db.delete(schema.calendarEvents).where(eq(schema.calendarEvents.id, e.id)).run();
  let eventsAdded = 0;
  for (const e of schedule.events ?? []) {
    if (e.cancelled || /term break|holiday/i.test(e.title) || e.type === "holiday") continue;
    if (e.end.slice(0, 16) <= nowIST) continue;
    db.insert(schema.calendarEvents)
      .values({
        userId,
        date: istDate(e.start),
        title: e.title,
        startTime: istTime(e.start),
        endTime: istTime(e.end),
        eventType: e.type === "exam" ? "OTHER" : "CLASS",
        location: e.room ?? null,
        source: "MESA",
        confirmed: true,
      })
      .run();
    eventsAdded++;
  }

  // 2. Assignments → tasks (only ones that can still be acted on).
  const graded = new Set((grades.assignmentMarks ?? []).map((g) => g.assignmentId));
  const subjects = db.select().from(schema.subjects).where(eq(schema.subjects.userId, userId)).all();
  const subjectId = (course: string | null) => {
    const name = subjectNameForCourse(course);
    return subjects.find((s) => s.name === name)?.id ?? null;
  };
  const unsubmitted: MesaSnapshot["unsubmitted"] = [];
  let tasksAdded = 0;
  let tasksClosed = 0;
  for (const a of assignments.assignments ?? []) {
    const marker = `mesa:${a.id}`;
    const local = db.select().from(schema.tasks).where(and(eq(schema.tasks.userId, userId), eq(schema.tasks.description, marker))).get();
    if (a.submissionStatus === "submitted") {
      if (local && local.status !== "COMPLETED") {
        db.update(schema.tasks).set({ status: "COMPLETED", updatedAt: new Date().toISOString() }).where(eq(schema.tasks.id, local.id)).run();
        tasksClosed++;
      }
      continue;
    }
    unsubmitted.push({ title: a.title, course: a.course, dueAt: a.dueAt, allowLate: !!a.allowLate, cutoffAt: a.cutoffAt });
    const deadlineOpen = !a.dueAt || new Date(a.dueAt) > now || (a.allowLate && (!a.cutoffAt || new Date(a.cutoffAt) > now));
    if (!deadlineOpen || graded.has(a.id) || local) continue;
    const days = a.dueAt ? Math.ceil((new Date(a.dueAt).getTime() - now.getTime()) / 86400e3) : null;
    db.insert(schema.tasks)
      .values({
        userId,
        subjectId: subjectId(a.course),
        title: a.title,
        description: marker,
        taskType: /presentation|project|assessment|assignment/i.test(a.title) ? "DEEP_WORK" : "PRACTICE",
        priority: days == null ? "P2" : days <= 1 ? "P0" : days <= 3 ? "P1" : "P2",
        estimatedMinutes: 60,
        deadline: a.dueAt ? istDate(a.dueAt) : null,
        source: "MESA",
      })
      .run();
    tasksAdded++;
  }

  const snapshot: MesaSnapshot = {
    syncedAt: now.toISOString(),
    profile: me ? { name: me.name, enrollmentNo: me.enrollmentNo, program: me.program, batch: me.batch } : null,
    courses: (courses.courses ?? []).map((c) => ({ title: c.title, term: c.term, instructor: c.instructor, instructorLinkedIn: c.instructorLinkedIn })),
    attendance: attendance.courses ?? [],
    grades: (grades.assignmentMarks ?? []).map((g) => ({
      assignment: g.assignment,
      course: g.course,
      marks: Number(g.marks),
      maxMarks: g.maxMarks == null ? null : Number(g.maxMarks),
      feedback: g.feedback,
    })),
    announcements: (ann.announcements ?? []).map((a) => ({ id: a.id, title: a.title, postedAt: a.postedAt })),
    unsubmitted,
  };
  kvSet("mesa_snapshot", snapshot);
  return { eventsAdded, tasksAdded, tasksClosed, unsubmitted: unsubmitted.length };
}
