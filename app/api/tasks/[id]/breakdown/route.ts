import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ownedTask } from "@/lib/access";
import { db, schema } from "@/lib/db";
import { authed } from "@/lib/http";
import { parseBody, taskType, text } from "@/lib/validate";

const Body = z.object({
  steps: z.array(z.object({ title: text(200, 1), taskType, estimatedMinutes: z.number().int().min(5).max(240) })).min(1).max(12),
});

export const POST = authed<{ id: string }>(async (req, user, { params }) => {
  const parent = await ownedTask(user.id, params.id);
  const { steps } = await parseBody(req, Body);

  await db.update(schema.tasks).set({ status: "BLOCKED", updatedAt: new Date().toISOString() }).where(and(eq(schema.tasks.id, parent.id), eq(schema.tasks.userId, user.id)));

  const children = await db
    .insert(schema.tasks)
    .values(
      steps.map((step) => ({
        userId: user.id,
        subjectId: parent.subjectId,
        topicId: parent.topicId,
        title: step.title,
        taskType: step.taskType,
        priority: parent.priority,
        estimatedMinutes: step.estimatedMinutes,
        deadline: parent.deadline,
        source: "BREAKDOWN",
        parentTaskId: parent.id,
      }))
    )
    .returning();
  return Response.json({ children });
});
