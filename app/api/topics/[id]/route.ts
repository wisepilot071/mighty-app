import { eq } from "drizzle-orm";
import { z } from "zod";
import { ownedTopic } from "@/lib/access";
import { db, schema } from "@/lib/db";
import { authed } from "@/lib/http";
import { recordLearningAndScheduleRevision } from "@/lib/revision";
import { parseBody, text } from "@/lib/validate";

const Body = z.object({
  confidence: z.number().int().min(1).max(5).optional(),
  whatLearned: text(500).nullable().optional(),
  recallResult: z.enum(["YES", "SOMEWHAT", "NO"]).nullable().optional(),
  name: text(120, 1).optional(),
  status: z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED"]).optional(),
  weakNotes: text(1000).nullable().optional(),
  strongNotes: text(1000).nullable().optional(),
  order: z.number().int().min(0).max(500).optional(),
});

export const PATCH = authed<{ id: string }>(async (req, user, { params }) => {
  const topic = await ownedTopic(user.id, params.id);
  const body = await parseBody(req, Body);

  if (typeof body.confidence === "number") {
    const result = await recordLearningAndScheduleRevision({
      userId: user.id,
      topicId: topic.id,
      whatLearned: body.whatLearned ?? null,
      confidence: body.confidence,
      recallResult: body.recallResult ?? null,
    });
    const updated = await ownedTopic(user.id, topic.id);
    return Response.json({ topic: updated, ...result });
  }

  const { name, status, weakNotes, strongNotes, order } = body;
  const [updated] = await db
    .update(schema.topics)
    .set({
      ...(name !== undefined && { name }),
      ...(status !== undefined && { status }),
      ...(weakNotes !== undefined && { weakNotes }),
      ...(strongNotes !== undefined && { strongNotes }),
      ...(order !== undefined && { order }),
      updatedAt: new Date().toISOString(),
    })
    .where(eq(schema.topics.id, topic.id))
    .returning();
  return Response.json({ topic: updated });
});
