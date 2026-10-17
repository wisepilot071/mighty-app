import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireCurrentUser } from "@/lib/current-user";
import { recordLearningAndScheduleRevision } from "@/lib/revision";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireCurrentUser();
  const body = await req.json();

  if (typeof body.confidence === "number") {
    const result = await recordLearningAndScheduleRevision({
      userId: user.id,
      topicId: id,
      whatLearned: body.whatLearned ?? null,
      confidence: body.confidence,
      recallResult: body.recallResult ?? null,
    });
    const topic = await db.select().from(schema.topics).where(eq(schema.topics.id, id)).get();
    return Response.json({ topic, ...result });
  }

  const allowed = ["name", "status", "weakNotes", "strongNotes", "order"] as const;
  const patch: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in body) patch[key] = body[key];
  }
  patch.updatedAt = new Date().toISOString();
  const [updated] = await db.update(schema.topics).set(patch).where(eq(schema.topics.id, id)).returning();
  return Response.json({ topic: updated });
}
