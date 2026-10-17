import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireCurrentUser } from "@/lib/current-user";
import { recordLearningAndScheduleRevision } from "@/lib/revision";

const GENERIC_FIELDS = [
  "title",
  "description",
  "taskType",
  "priority",
  "estimatedMinutes",
  "actualMinutes",
  "deadline",
  "status",
  "scheduledDate",
  "scheduledStart",
  "scheduledEnd",
  "missedReason",
  "order",
] as const;

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireCurrentUser();
  const body = await req.json();

  const task = await db.select().from(schema.tasks).where(eq(schema.tasks.id, id)).get();
  if (!task) return Response.json({ error: "Not found" }, { status: 404 });

  const patch: Record<string, unknown> = {};
  for (const key of GENERIC_FIELDS) {
    if (key in body) patch[key] = body[key];
  }
  patch.updatedAt = new Date().toISOString();

  let revisionResult: Awaited<ReturnType<typeof recordLearningAndScheduleRevision>> | null = null;

  if (body.status === "COMPLETED") {
    await db.insert(schema.studySessions).values({
      userId: user.id,
      taskId: id,
      actualMinutes: body.actualMinutes ?? task.estimatedMinutes,
      completionStatus: "COMPLETED",
      endedAt: new Date().toISOString(),
    });

    if (task.topicId && typeof body.confidence === "number") {
      revisionResult = await recordLearningAndScheduleRevision({
        userId: user.id,
        topicId: task.topicId,
        taskId: id,
        whatLearned: body.whatLearned ?? null,
        confidence: body.confidence,
        recallResult: body.recallResult ?? null,
      });
    }
  }

  const [updated] = await db.update(schema.tasks).set(patch).where(eq(schema.tasks.id, id)).returning();
  return Response.json({ task: updated, revision: revisionResult });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await db.delete(schema.tasks).where(eq(schema.tasks.id, id));
  return Response.json({ ok: true });
}
