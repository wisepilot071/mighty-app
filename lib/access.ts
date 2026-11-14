import { and, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { HttpError } from "./http";

/**
 * Ownership checks. A record id in a URL or request body is never trusted: it is looked up together with the
 * signed-in student's id, so someone else's record simply does not exist as far as the request is concerned.
 * Each returns the row or throws a 404 (the same answer for "missing" and "not yours", so ids can't be probed).
 */
const notFound = () => new HttpError(404, "Not found");

export async function findOwnedSubject(userId: string, id: string) {
  const [row] = await db.select().from(schema.subjects).where(and(eq(schema.subjects.id, id), eq(schema.subjects.userId, userId))).limit(1);
  return row ?? null;
}
export async function ownedSubject(userId: string, id: string) {
  const row = await findOwnedSubject(userId, id);
  if (!row) throw notFound();
  return row;
}

export async function ownedTopic(userId: string, id: string) {
  const [row] = await db
    .select({ topic: schema.topics })
    .from(schema.topics)
    .innerJoin(schema.subjects, eq(schema.subjects.id, schema.topics.subjectId))
    .where(and(eq(schema.topics.id, id), eq(schema.subjects.userId, userId)))
    .limit(1);
  if (!row) throw notFound();
  return row.topic;
}

export async function ownedTask(userId: string, id: string) {
  const [row] = await db.select().from(schema.tasks).where(and(eq(schema.tasks.id, id), eq(schema.tasks.userId, userId))).limit(1);
  if (!row) throw notFound();
  return row;
}

export async function ownedEvent(userId: string, id: string) {
  const [row] = await db.select().from(schema.calendarEvents).where(and(eq(schema.calendarEvents.id, id), eq(schema.calendarEvents.userId, userId))).limit(1);
  if (!row) throw notFound();
  return row;
}

/** Whether an id given for a new record's subject/topic belongs to this student. null/undefined passes through. */
export async function assertOwnedSubjectId(userId: string, id: unknown): Promise<string | null> {
  if (id == null || id === "") return null;
  if (typeof id !== "string") throw new HttpError(400, "Invalid subject");
  await ownedSubject(userId, id);
  return id;
}
export async function assertOwnedTopicId(userId: string, id: unknown): Promise<string | null> {
  if (id == null || id === "") return null;
  if (typeof id !== "string") throw new HttpError(400, "Invalid topic");
  await ownedTopic(userId, id);
  return id;
}
