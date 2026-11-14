import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ownedSubject } from "@/lib/access";
import { db, schema } from "@/lib/db";
import { getTopics } from "@/lib/data";
import { authed } from "@/lib/http";
import { color, parseBody, priority, text } from "@/lib/validate";

const Patch = z
  .object({
    name: text(80, 1),
    color,
    icon: text(30),
    priority,
    targetHoursPerWeek: z.number().min(0).max(60),
    description: text(500).nullable(),
    recurringRequirements: z.array(text(160)).max(12),
    order: z.number().int().min(0).max(500),
    archived: z.boolean(),
  })
  .partial();

export const GET = authed<{ id: string }>(async (_req, user, { params }) => {
  const subject = await ownedSubject(user.id, params.id);
  const topics = await getTopics(user.id, subject.id);
  const tasks = await db.select().from(schema.tasks).where(and(eq(schema.tasks.subjectId, subject.id), eq(schema.tasks.userId, user.id)));
  return Response.json({ subject, topics, tasks });
});

export const PATCH = authed<{ id: string }>(async (req, user, { params }) => {
  const subject = await ownedSubject(user.id, params.id);
  const patch = await parseBody(req, Patch);
  const [updated] = await db
    .update(schema.subjects)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(and(eq(schema.subjects.id, subject.id), eq(schema.subjects.userId, user.id)))
    .returning();
  return Response.json({ subject: updated });
});
