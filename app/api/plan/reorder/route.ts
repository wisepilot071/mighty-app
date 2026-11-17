import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getEventsForDate } from "@/lib/data";
import { authed } from "@/lib/http";
import { computeCapacity, layoutInFixedOrder } from "@/lib/scheduler";
import { todayISO, withLunch } from "@/lib/time";
import { isoDate, parseBody } from "@/lib/validate";

const Body = z.object({ date: isoDate.optional(), orderedTaskIds: z.array(z.string().max(64)).max(100) });

export const POST = authed(async (req, user) => {
  const body = await parseBody(req, Body);
  const date = body.date ?? todayISO();
  const orderedTaskIds = body.orderedTaskIds;

  // only this student's tasks are ever read or moved
  const tasks = orderedTaskIds.length ? await db.select().from(schema.tasks).where(and(inArray(schema.tasks.id, orderedTaskIds), eq(schema.tasks.userId, user.id))) : [];
  const byId = new Map(tasks.map((t) => [t.id, t]));

  const events = await getEventsForDate(user.id, date);
  const capacity = computeCapacity({
    earliestStudyStart: user.earliestStudyStart,
    dailyEndTime: user.dailyEndTime,
    protectedBreaks: withLunch(user.protectedBreaks),
    events: events.map((e) => ({ title: e.title, startTime: e.startTime, endTime: e.endTime })),
    bufferPercent: user.bufferPercent,
  });

  const tasksInOrder = orderedTaskIds
    .map((id) => byId.get(id))
    .filter((t): t is NonNullable<typeof t> => !!t)
    .map((t) => ({ id: t.id, minutes: t.actualMinutes ?? t.estimatedMinutes }));

  const layout = layoutInFixedOrder({ capacity, tasksInOrder, minBlockMinutes: user.minBlockMinutes, maxBlockMinutes: user.maxBlockMinutes });

  const firstSeen = new Map<string, { start: string; end: string; order: number }>();
  layout.forEach((block, idx) => {
    const existing = firstSeen.get(block.taskId);
    if (!existing) firstSeen.set(block.taskId, { start: block.start, end: block.end, order: idx });
    else existing.end = block.end;
  });

  for (const [taskId, info] of firstSeen) {
    await db
      .update(schema.tasks)
      .set({ scheduledStart: info.start, scheduledEnd: info.end, order: info.order, updatedAt: new Date().toISOString() })
      .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.userId, user.id)));
  }
  return Response.json({ ok: true });
});
