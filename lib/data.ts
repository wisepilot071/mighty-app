import { and, eq, gte, lte, isNull, or, ne, desc, asc, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import type { CandidateTask } from "./scheduler";
import { todayISO } from "./time";
import type { Priority } from "./types";

export async function getSubjects(userId: string) {
  return db
    .select()
    .from(schema.subjects)
    .where(and(eq(schema.subjects.userId, userId), eq(schema.subjects.archived, false)))
    .orderBy(asc(schema.subjects.order));
}

export async function getSubject(id: string) {
  return db.select().from(schema.subjects).where(eq(schema.subjects.id, id)).get();
}

export async function getTopics(subjectId: string) {
  return db.select().from(schema.topics).where(eq(schema.topics.subjectId, subjectId)).orderBy(asc(schema.topics.order));
}

export async function getSubjectProgress(subjectId: string) {
  const topics = await getTopics(subjectId);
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
 * taken from the subject's own recurring requirements, so the planner always has something to put first.
 * Skipped when the subject already has open work, and never created twice for the same day.
 */
const FOCUS_MINUTES = { P0: 45, P1: 30 } as const;

export function ensureFocusTasks(userId: string, dateISO: string) {
  const dayNumber = Math.floor(new Date(`${dateISO}T00:00:00Z`).getTime() / 86400e3);
  const focus = db
    .select()
    .from(schema.subjects)
    .where(and(eq(schema.subjects.userId, userId), eq(schema.subjects.archived, false), inArray(schema.subjects.priority, ["P0", "P1"])))
    .all();
  for (const s of focus) {
    const routines = s.recurringRequirements ?? [];
    if (routines.length === 0) continue;
    if (s.priority === "P1" && dayNumber % 2 !== 0) continue;
    const marker = `focus:${s.id}:${dateISO}`;
    const already = db.select({ id: schema.tasks.id }).from(schema.tasks).where(and(eq(schema.tasks.userId, userId), eq(schema.tasks.description, marker))).get();
    if (already) continue;
    const open = db
      .select({ id: schema.tasks.id })
      .from(schema.tasks)
      .where(and(eq(schema.tasks.userId, userId), eq(schema.tasks.subjectId, s.id), or(eq(schema.tasks.status, "NOT_STARTED"), eq(schema.tasks.status, "IN_PROGRESS"))))
      .get();
    if (open) continue;
    db.insert(schema.tasks)
      .values({
        userId,
        subjectId: s.id,
        title: routines[dayNumber % routines.length],
        description: marker,
        taskType: s.name === "Power of Communication" ? "SPEAKING" : "PRACTICE",
        priority: "P2",
        estimatedMinutes: FOCUS_MINUTES[s.priority as "P0" | "P1"],
        source: "FOCUS",
      })
      .run();
  }
}

/** Tasks eligible for today's plan: overdue/due-today/no-deadline not-started or in-progress tasks,
 *  plus tasks already accepted onto today's schedule. */
export async function getCandidateTasksForDate(userId: string, dateISO: string): Promise<CandidateTask[]> {
  ensureFocusTasks(userId, dateISO);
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
        or(isNull(schema.tasks.deadline), lte(schema.tasks.deadline, dateISO), eq(schema.tasks.scheduledDate, dateISO))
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
    .select()
    .from(schema.revisionItems)
    .where(and(eq(schema.revisionItems.userId, userId), eq(schema.revisionItems.status, "PENDING"), lte(schema.revisionItems.reviewDate, dateISO)));
  return rows.length;
}

export async function getTodayCheckin(userId: string, dateISO: string) {
  return db
    .select()
    .from(schema.dailyCheckins)
    .where(and(eq(schema.dailyCheckins.userId, userId), eq(schema.dailyCheckins.date, dateISO)))
    .get();
}

export async function getDuoSnapshot(userId: string) {
  const dateISO = todayISO();
  const tasksToday = await db.select().from(schema.tasks).where(and(eq(schema.tasks.userId, userId), eq(schema.tasks.scheduledDate, dateISO)));
  const completed = tasksToday.filter((t) => t.status === "COMPLETED").length;
  const totalMinutes = tasksToday.filter((t) => t.status === "COMPLETED").reduce((s, t) => s + (t.actualMinutes ?? t.estimatedMinutes), 0);

  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekAgoISO = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(2, "0")}-${String(weekAgo.getDate()).padStart(2, "0")}`;
  const weekTasks = await db
    .select()
    .from(schema.tasks)
    .where(and(eq(schema.tasks.userId, userId), gte(schema.tasks.scheduledDate, weekAgoISO)));
  const weekScheduled = weekTasks.filter((t) => t.scheduledDate);
  const weekCompleted = weekScheduled.filter((t) => t.status === "COMPLETED");
  const completionRate = weekScheduled.length > 0 ? Math.round((weekCompleted.length / weekScheduled.length) * 100) : 0;

  return {
    tasksTotal: tasksToday.length,
    tasksCompleted: completed,
    studyMinutes: totalMinutes,
    weeklyCompletionRate: completionRate,
  };
}

export async function getLastSession(userId: string) {
  return db.select().from(schema.studySessions).where(eq(schema.studySessions.userId, userId)).orderBy(desc(schema.studySessions.createdAt)).get();
}

export { ne };

/** Open tasks due today or tomorrow (or already overdue). Drives the "rainy window" in the library scene. */
export async function getUrgentDeadlineCount(userId: string, tomorrowISO: string): Promise<number> {
  const rows = await db
    .select({ id: schema.tasks.id })
    .from(schema.tasks)
    .where(
      and(
        eq(schema.tasks.userId, userId),
        or(eq(schema.tasks.status, "NOT_STARTED"), eq(schema.tasks.status, "IN_PROGRESS")),
        lte(schema.tasks.deadline, tomorrowISO)
      )
    );
  return rows.length;
}
