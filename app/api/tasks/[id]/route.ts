import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { assertOwnedTopicId, ownedTask } from "@/lib/access";
import { db, schema } from "@/lib/db";
import { authed } from "@/lib/http";
import { recordLearningAndScheduleRevision } from "@/lib/revision";
import { hhmm, isoDate, parseBody, priority, taskStatus, taskType, text } from "@/lib/validate";

const Patch = z.object({
  title: text(200, 1).optional(),
  description: text(1000).nullable().optional(),
  taskType: taskType.optional(),
  priority: priority.optional(),
  estimatedMinutes: z.number().int().min(5).max(600).optional(),
  actualMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  deadline: isoDate.nullable().optional(),
  status: taskStatus.optional(),
  scheduledDate: isoDate.nullable().optional(),
  scheduledStart: hhmm.nullable().optional(),
  scheduledEnd: hhmm.nullable().optional(),
  missedReason: text(120).nullable().optional(),
  order: z.number().int().min(0).max(1000).optional(),
  // used together with status=COMPLETED to record what was learned
  confidence: z.number().int().min(1).max(5).optional(),
  whatLearned: text(500).nullable().optional(),
  recallResult: z.enum(["YES", "SOMEWHAT", "NO"]).nullable().optional(),
});

export const PATCH = authed<{ id: string }>(async (req, user, { params }) => {
  const task = await ownedTask(user.id, params.id);
  const { confidence, whatLearned, recallResult, ...fields } = await parseBody(req, Patch);
  const patch = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));

  let revisionResult: Awaited<ReturnType<typeof recordLearningAndScheduleRevision>> | null = null;

  if (fields.status === "COMPLETED") {
    await db.insert(schema.studySessions).values({
      userId: user.id,
      taskId: task.id,
      actualMinutes: fields.actualMinutes ?? task.estimatedMinutes,
      completionStatus: "COMPLETED",
      endedAt: new Date().toISOString(),
    });
    if (task.topicId && typeof confidence === "number") {
      await assertOwnedTopicId(user.id, task.topicId);
      revisionResult = await recordLearningAndScheduleRevision({ userId: user.id, topicId: task.topicId, taskId: task.id, whatLearned: whatLearned ?? null, confidence, recallResult: recallResult ?? null });
    }
  }

  const [updated] = await db
    .update(schema.tasks)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(and(eq(schema.tasks.id, task.id), eq(schema.tasks.userId, user.id)))
    .returning();
  return Response.json({ task: updated, revision: revisionResult });
});

export const DELETE = authed<{ id: string }>(async (_req, user, { params }) => {
  const task = await ownedTask(user.id, params.id);
  await db.delete(schema.tasks).where(and(eq(schema.tasks.id, task.id), eq(schema.tasks.userId, user.id)));
  return Response.json({ ok: true });
});
