import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { assertOwnedSubjectId, assertOwnedTopicId } from "@/lib/access";
import { db, schema } from "@/lib/db";
import { authed } from "@/lib/http";
import { shouldSuggestBreakdown, suggestBreakdown } from "@/lib/breakdown";
import { isoDate, parseBody, parseQuery, priority, taskStatus, taskType, text } from "@/lib/validate";

const Create = z.object({
  title: text(200, 1),
  subjectId: z.string().max(64).nullable().optional(),
  topicId: z.string().max(64).nullable().optional(),
  description: text(1000).nullable().optional(),
  taskType: taskType.optional(),
  priority: priority.optional(),
  estimatedMinutes: z.number().int().min(5).max(600).optional(),
  deadline: isoDate.nullable().optional(),
});

export const GET = authed(async (req, user) => {
  const { status } = parseQuery(new URL(req.url), z.object({ status: taskStatus.optional() }));
  const conditions = [eq(schema.tasks.userId, user.id)];
  if (status) conditions.push(eq(schema.tasks.status, status));

  const tasks = await db
    .select({ task: schema.tasks, subjectName: schema.subjects.name, subjectColor: schema.subjects.color })
    .from(schema.tasks)
    .leftJoin(schema.subjects, eq(schema.tasks.subjectId, schema.subjects.id))
    .where(and(...conditions))
    .orderBy(desc(schema.tasks.createdAt));
  return Response.json({ tasks });
});

export const POST = authed(async (req, user) => {
  const body = await parseBody(req, Create);
  const subjectId = await assertOwnedSubjectId(user.id, body.subjectId);
  const topicId = await assertOwnedTopicId(user.id, body.topicId);
  const estimatedMinutes = body.estimatedMinutes ?? 30;

  const [created] = await db
    .insert(schema.tasks)
    .values({
      userId: user.id,
      subjectId,
      topicId,
      title: body.title,
      description: body.description ?? null,
      taskType: body.taskType ?? "PRACTICE",
      priority: body.priority ?? "P2",
      estimatedMinutes,
      deadline: body.deadline ?? null,
      source: "MANUAL",
    })
    .returning();

  let subjectName: string | null = null;
  if (subjectId) {
    const [subject] = await db.select({ name: schema.subjects.name }).from(schema.subjects).where(and(eq(schema.subjects.id, subjectId), eq(schema.subjects.userId, user.id))).limit(1);
    subjectName = subject?.name ?? null;
  }
  const breakdownSuggestion = shouldSuggestBreakdown(estimatedMinutes) ? suggestBreakdown(subjectName ?? created.title, estimatedMinutes) : null;
  return Response.json({ task: created, breakdownSuggestion });
});
