import { and, asc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import { addDaysISO } from "./time";
import { db, schema } from "./db";
import type { CandidateTask } from "./scheduler";
import type { Priority } from "./types";

/**
 * Every function here takes the signed-in student's id and filters by it, including the ones that look up a
 * subject's topics (they join through subjects.user_id). None of them can return another student's rows.
 */

export async function getSubjects(userId: string) {
  return db
    .select()
    .from(schema.subjects)
    .where(and(eq(schema.subjects.userId, userId), eq(schema.subjects.archived, false)))
    .orderBy(asc(schema.subjects.order), asc(schema.subjects.name));
}

export async function getTopics(userId: string, subjectId: string) {
  const rows = await db
    .select({ topic: schema.topics })
    .from(schema.topics)
    .innerJoin(schema.subjects, eq(schema.subjects.id, schema.topics.subjectId))
    .where(and(eq(schema.topics.subjectId, subjectId), eq(schema.subjects.userId, userId)))
    .orderBy(asc(schema.topics.order));
  return rows.map((r) => r.topic);
}

export async function getSubjectProgress(userId: string, subjectId: string) {
  const topics = await getTopics(userId, subjectId);
  const total = topics.length;
  const completed = topics.filter((t) => t.status === "COMPLETED").length;
  const inProgress = topics.filter((t) => t.status === "IN_PROGRESS").length;
  const notStarted = topics.filter((t) => t.status === "NOT_STARTED").length;
  const weak = topics.filter((t) => (t.confidence ?? 5) <= 2).length;
  const strong = topics.filter((t) => (t.confidence ?? 0) >= 4).length;
  return {
    total,
    completed,
    inProgress,
    notStarted,
    weak,
    strong,
    progressPct: total > 0 ? Math.round((completed / total) * 100) : 0,
  };
}

export async function getEventsForDate(userId: string, dateISO: string) {
  return db
    .select()
    .from(schema.calendarEvents)
    .where(and(eq(schema.calendarEvents.userId, userId), eq(schema.calendarEvents.date, dateISO), eq(schema.calendarEvents.confirmed, true)))
    .orderBy(asc(schema.calendarEvents.startTime));
}

export async function getUnconfirmedEvents(userId: string) {
  return db
    .select()
    .from(schema.calendarEvents)
    .where(and(eq(schema.calendarEvents.userId, userId), eq(schema.calendarEvents.confirmed, false)))
    .orderBy(asc(schema.calendarEvents.date), asc(schema.calendarEvents.startTime));
}

/**
 * Focus subjects (P0) get a practice task every day and subjects that need extra work (P1) every other day,
 * so the planner always has something to put first. The task comes from the subject's own recurring routines when
 * the student has written any, otherwise from a short generic list that works for any course.
 * Skipped when the subject already has open work, and never created twice for the same day.
 */
const FOCUS_MINUTES = { P0: 45, P1: 30 } as const;
const GENERIC_ROUTINES = [
  "Review the latest class and redo one exercise without looking at the answer",
  "Summarise the last session in 5 lines without notes",
  "Work one problem or case end to end and write down the rule you used",
  "Write down the 3 things you are least sure about, then look them up",
];

export async function ensureFocusTasks(userId: string, dateISO: string) {
  const dayNumber = Math.floor(new Date(`${dateISO}T00:00:00Z`).getTime() / 86400e3);
  const focus = await db
    .select()
    .from(schema.subjects)
    .where(and(eq(schema.subjects.userId, userId), eq(schema.subjects.archived, false), inArray(schema.subjects.priority, ["P0", "P1"])));
  for (const [index, s] of focus.entries()) {
    if (s.priority === "P1" && dayNumber % 2 !== 0) continue;
    const marker = `focus:${s.id}:${dateISO}`;
    const [already] = await db.select({ id: schema.tasks.id }).from(schema.tasks).where(and(eq(schema.tasks.userId, userId), eq(schema.tasks.description, marker))).limit(1);
    if (already) continue;
    const [open] = await db
      .select({ id: schema.tasks.id })
      .from(schema.tasks)
      .where(and(eq(schema.tasks.userId, userId), eq(schema.tasks.subjectId, s.id), or(eq(schema.tasks.status, "NOT_STARTED"), eq(schema.tasks.status, "IN_PROGRESS"))))
      .limit(1);
    if (open) continue;
    const routines = s.recurringRequirements?.length ? s.recurringRequirements : GENERIC_ROUTINES;
    await db.insert(schema.tasks).values({
      userId,
      subjectId: s.id,
      title: routines[(dayNumber + index) % routines.length],
      description: marker,
      taskType: /communicat|speak/i.test(s.name) ? "SPEAKING" : "PRACTICE",
      priority: "P2",
      estimatedMinutes: FOCUS_MINUTES[s.priority as "P0" | "P1"],
      source: "FOCUS",
    });
  }
}

/** Tasks eligible for today's plan: overdue/due-today/no-deadline not-started or in-progress tasks,
 *  plus tasks already accepted onto today's schedule. */
export async function getCandidateTasksForDate(userId: string, dateISO: string): Promise<CandidateTask[]> {
  await ensureFocusTasks(userId, dateISO);
  const rows = await db
    .select({
      id: schema.tasks.id,
      title: schema.tasks.title,
      taskType: schema.tasks.taskType,
      priority: schema.tasks.priority,
      estimatedMinutes: schema.tasks.estimatedMinutes,
      deadline: schema.tasks.deadline,
      status: schema.tasks.status,
      scheduledDate: schema.tasks.scheduledDate,
      topicId: schema.tasks.topicId,
      subjectId: schema.subjects.id,
      subjectName: schema.subjects.name,
      subjectColor: schema.subjects.color,
      subjectPriority: schema.subjects.priority,
      topicConfidence: schema.topics.confidence,
    })
    .from(schema.tasks)
    .leftJoin(schema.subjects, eq(schema.tasks.subjectId, schema.subjects.id))
    .leftJoin(schema.topics, eq(schema.tasks.topicId, schema.topics.id))
    .where(
      and(
        eq(schema.tasks.userId, userId),
        or(eq(schema.tasks.status, "NOT_STARTED"), eq(schema.tasks.status, "IN_PROGRESS")),
        or(isNull(schema.tasks.deadline), and(gte(schema.tasks.deadline, addDaysISO(dateISO, -3)), lte(schema.tasks.deadline, addDaysISO(dateISO, 7))), eq(schema.tasks.scheduledDate, dateISO))
      )
    );

  const revisionDueTopicIds = new Set(
    (
      await db
        .select({ topicId: schema.revisionItems.topicId })
        .from(schema.revisionItems)
        .where(and(eq(schema.revisionItems.userId, userId), eq(schema.revisionItems.status, "PENDING"), lte(schema.revisionItems.reviewDate, dateISO)))
    ).map((r) => r.topicId)
  );

  return rows
    .filter((r) => {
      // exclude tasks explicitly scheduled for a different (future) day
      if (r.scheduledDate && r.scheduledDate !== dateISO) return false;
      return true;
    })
    .map((r) => ({
      id: r.id,
      title: r.title,
      subjectId: r.subjectId,
      subjectName: r.subjectName,
      subjectColor: r.subjectColor,
      subjectPriority: (r.subjectPriority as Priority | null) ?? null,
      taskType: r.taskType,
      priority: r.priority as Priority,
      estimatedMinutes: r.estimatedMinutes,
      deadline: r.deadline,
      topicConfidence: r.topicConfidence,
      isRevisionDue: r.topicId ? revisionDueTopicIds.has(r.topicId) : false,
      wasMoved: r.status === "IN_PROGRESS",
    }));
}

export async function getAcceptedTasksForDate(userId: string, dateISO: string) {
  return db
    .select({
      task: schema.tasks,
      subjectName: schema.subjects.name,
      subjectColor: schema.subjects.color,
    })
    .from(schema.tasks)
    .leftJoin(schema.subjects, eq(schema.tasks.subjectId, schema.subjects.id))
    .where(and(eq(schema.tasks.userId, userId), eq(schema.tasks.scheduledDate, dateISO)))
    .orderBy(asc(schema.tasks.scheduledStart), asc(schema.tasks.order));
}

export async function getRevisionDueCount(userId: string, dateISO: string) {
  const rows = await db
    .select({ id: schema.revisionItems.id })
    .from(schema.revisionItems)
    .where(and(eq(schema.revisionItems.userId, userId), eq(schema.revisionItems.status, "PENDING"), lte(schema.revisionItems.reviewDate, dateISO)));
  return rows.length;
}

export async function getTodayCheckin(userId: string, dateISO: string) {
  const [row] = await db
    .select()
    .from(schema.dailyCheckins)
    .where(and(eq(schema.dailyCheckins.userId, userId), eq(schema.dailyCheckins.date, dateISO)))
    .limit(1);
  return row ?? null;
}

/** Open tasks due today or tomorrow (or already overdue). Drives the "rainy window" in the library scene. */
export async function getUrgentDeadlineCount(userId: string, tomorrowISO: string): Promise<number> {
  const rows = await db
    .select({ id: schema.tasks.id })
    .from(schema.tasks)
    .where(and(eq(schema.tasks.userId, userId), or(eq(schema.tasks.status, "NOT_STARTED"), eq(schema.tasks.status, "IN_PROGRESS")), lte(schema.tasks.deadline, tomorrowISO)));
  return rows.length;
}
