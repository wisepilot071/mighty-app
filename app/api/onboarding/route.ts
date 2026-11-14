import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { authed, HttpError } from "@/lib/http";
import { hhmm, id, parseBody, priority, text } from "@/lib/validate";

const Body = z.object({
  earliestStudyStart: hhmm.optional(),
  dailyEndTime: hhmm.optional(),
  protectedBreaks: z.array(z.object({ label: text(40), start: hhmm, end: hhmm })).max(6).optional(),
  weeklyTargetMinutes: z.number().int().min(60).max(3000).optional(),
  showInDirectory: z.boolean().optional(),
  /** subject id -> the student's choice: P0 focus, P1 needs extra work, P2 normal */
  priorities: z.record(id, priority).optional(),
});

export const POST = authed(async (req, user) => {
  const body = await parseBody(req, Body);

  if (body.priorities) {
    const ids = Object.keys(body.priorities);
    if (ids.length > 40) throw new HttpError(400, "Too many subjects");
    if (Object.values(body.priorities).filter((p) => p === "P0").length > 3) throw new HttpError(400, "Pick at most 3 focus subjects so each one gets real time.");
    // every id must be one of THIS student's subjects
    const mine = ids.length ? await db.select({ id: schema.subjects.id }).from(schema.subjects).where(and(eq(schema.subjects.userId, user.id), inArray(schema.subjects.id, ids))) : [];
    if (mine.length !== ids.length) throw new HttpError(404, "Not found");
    for (const [subjectId, p] of Object.entries(body.priorities)) {
      await db.update(schema.subjects).set({ priority: p, updatedAt: new Date().toISOString() }).where(and(eq(schema.subjects.id, subjectId), eq(schema.subjects.userId, user.id)));
    }
  }

  await db
    .update(schema.users)
    .set({
      dailyEndTime: body.dailyEndTime ?? user.dailyEndTime,
      earliestStudyStart: body.earliestStudyStart ?? user.earliestStudyStart,
      protectedBreaks: body.protectedBreaks ?? user.protectedBreaks,
      weeklyTargetMinutes: body.weeklyTargetMinutes ?? user.weeklyTargetMinutes,
      showInDirectory: body.showInDirectory ?? user.showInDirectory,
      onboardingComplete: true,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(schema.users.id, user.id));

  return Response.json({ ok: true });
});
