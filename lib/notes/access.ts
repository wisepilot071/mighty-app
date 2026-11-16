import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "../db";
import type { User } from "../auth";

export type NoteRow = typeof schema.classNotes.$inferSelect;

export interface CourseCard {
  courseId: string;
  name: string;
  color: string;
  term: string | null;
  instructor: string | null;
  ready: number;
  total: number;
  latest: string | null;
}

/** The courses this student is taking now. Notes are only ever reachable through a course the student has. */
async function myCourses(user: User) {
  const rows = await db
    .select({ courseId: schema.subjects.nexusCourseId, name: schema.subjects.name, color: schema.subjects.color, term: schema.subjects.term })
    .from(schema.subjects)
    .where(and(eq(schema.subjects.userId, user.id), isNotNull(schema.subjects.nexusCourseId), eq(schema.subjects.archived, false)));
  const current = user.currentTerm ? rows.filter((r) => r.term === user.currentTerm) : rows;
  return (current.length ? current : rows).filter((r): r is typeof r & { courseId: string } => !!r.courseId);
}

export async function myNoteCourses(user: User): Promise<CourseCard[]> {
  const courses = await myCourses(user);
  if (!courses.length) return [];
  const ids = courses.map((c) => c.courseId);
  const stats = await db
    .select({
      courseId: schema.classNotes.courseId,
      total: sql<number>`count(*)::int`,
      ready: sql<number>`count(*) filter (where ${schema.classNotes.status} = 'READY')::int`,
      latest: sql<string | null>`max(${schema.classNotes.sessionDate}) filter (where ${schema.classNotes.status} = 'READY')`,
      instructor: sql<string | null>`max(${schema.classNotes.instructor})`,
    })
    .from(schema.classNotes)
    .where(inArray(schema.classNotes.courseId, ids))
    .groupBy(schema.classNotes.courseId);
  const by = new Map(stats.map((s) => [s.courseId, s]));
  return courses
    .map((c) => ({ courseId: c.courseId, name: c.name, color: c.color, term: c.term, instructor: by.get(c.courseId)?.instructor ?? null, ready: by.get(c.courseId)?.ready ?? 0, total: by.get(c.courseId)?.total ?? 0, latest: by.get(c.courseId)?.latest ?? null }))
    .sort((a, b) => Number(b.ready > 0) - Number(a.ready > 0) || (b.latest ?? "").localeCompare(a.latest ?? "") || a.name.localeCompare(b.name));
}

export async function ownsCourse(userId: string, courseId: string) {
  const [row] = await db
    .select({ name: schema.subjects.name, color: schema.subjects.color, term: schema.subjects.term })
    .from(schema.subjects)
    .where(and(eq(schema.subjects.userId, userId), eq(schema.subjects.nexusCourseId, courseId), eq(schema.subjects.archived, false)))
    .limit(1);
  return row ?? null;
}

const LIST_COLS = {
  id: schema.classNotes.id,
  courseId: schema.classNotes.courseId,
  sessionTitle: schema.classNotes.sessionTitle,
  sessionDate: schema.classNotes.sessionDate,
  status: schema.classNotes.status,
  qualityScore: schema.classNotes.qualityScore,
  qualityGrade: schema.classNotes.qualityGrade,
  durationMin: schema.classNotes.durationMin,
  title: sql<string | null>`${schema.classNotes.notes}->>'title'`,
};
export interface ListedNote {
  id: string;
  courseId: string;
  sessionTitle: string;
  sessionDate: string | null;
  status: string;
  qualityScore: number | null;
  qualityGrade: string | null;
  durationMin: number | null;
  title: string | null;
}

export async function sessionsForCourse(user: User, courseId: string) {
  const course = await ownsCourse(user.id, courseId);
  if (!course) return null;
  const sessions = await db.select(LIST_COLS).from(schema.classNotes).where(eq(schema.classNotes.courseId, courseId)).orderBy(desc(schema.classNotes.sessionDate));
  return { course, sessions };
}

/** A note, but only if it belongs to a course this student has (a stranger's id just isn't found). */
export async function noteForUser(user: User, noteId: string): Promise<NoteRow | null> {
  const [row] = await db
    .select({ note: schema.classNotes })
    .from(schema.classNotes)
    .innerJoin(
      schema.subjects,
      and(eq(schema.subjects.nexusCourseId, schema.classNotes.courseId), eq(schema.subjects.userId, user.id), eq(schema.subjects.archived, false))
    )
    .where(eq(schema.classNotes.id, noteId))
    .limit(1);
  return row?.note ?? null;
}

export async function readyNotesForCourse(user: User, courseId: string): Promise<NoteRow[]> {
  if (!(await ownsCourse(user.id, courseId))) return [];
  return db
    .select()
    .from(schema.classNotes)
    .where(and(eq(schema.classNotes.courseId, courseId), eq(schema.classNotes.status, "READY")))
    .orderBy(asc(schema.classNotes.sessionDate));
}

export const myCourseIds = async (user: User) => (await myCourses(user)).map((c) => c.courseId);

export interface RecentNote {
  id: string;
  courseId: string;
  course: string;
  color: string;
  sessionTitle: string;
  sessionDate: string | null;
  title: string | null;
}

/** The newest ready notes across this student's own courses (Home and the top of Notes). */
export async function recentNotes(user: User, limit = 4): Promise<RecentNote[]> {
  const courses = await myCourses(user);
  if (!courses.length) return [];
  const byId = new Map(courses.map((c) => [c.courseId, c]));
  const rows = await db
    .select({ id: schema.classNotes.id, courseId: schema.classNotes.courseId, sessionTitle: schema.classNotes.sessionTitle, sessionDate: schema.classNotes.sessionDate, title: sql<string | null>`${schema.classNotes.notes}->>'title'` })
    .from(schema.classNotes)
    .where(and(inArray(schema.classNotes.courseId, [...byId.keys()]), eq(schema.classNotes.status, "READY")))
    .orderBy(desc(schema.classNotes.sessionDate), desc(schema.classNotes.generatedAt))
    .limit(limit);
  return rows.map((r) => ({ ...r, course: byId.get(r.courseId)?.name ?? "", color: byId.get(r.courseId)?.color ?? "var(--accent)" }));
}
