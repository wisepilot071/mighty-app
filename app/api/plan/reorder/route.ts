import { eq, inArray } from "drizzle-orm";
import { requireCurrentUser } from "@/lib/current-user";
import { db, schema } from "@/lib/db";
import { getEventsForDate } from "@/lib/data";
import { computeCapacity, layoutInFixedOrder } from "@/lib/scheduler";
import { todayISO } from "@/lib/time";

export async function POST(request: Request) {
  const user = await requireCurrentUser();
  const body = await request.json();
  const date: string = body.date ?? todayISO();
  const orderedTaskIds: string[] = body.orderedTaskIds ?? [];

  const tasks = await db.select().from(schema.tasks).where(inArray(schema.tasks.id, orderedTaskIds));
  const byId = new Map(tasks.map((t) => [t.id, t]));

  const events = await getEventsForDate(user.id, date);
  const capacity = computeCapacity({
    earliestStudyStart: user.earliestStudyStart,
    dailyEndTime: user.dailyEndTime,
    protectedBreaks: user.protectedBreaks,
    events: events.map((e) => ({ title: e.title, startTime: e.startTime, endTime: e.endTime })),
    bufferPercent: user.bufferPercent,
  });

  const tasksInOrder = orderedTaskIds
    .map((id) => byId.get(id))
    .filter((t): t is NonNullable<typeof t> => !!t)
    .map((t) => ({ id: t.id, minutes: t.actualMinutes ?? t.estimatedMinutes }));

  const layout = layoutInFixedOrder({
    capacity,
    tasksInOrder,
    minBlockMinutes: user.minBlockMinutes,
    maxBlockMinutes: user.maxBlockMinutes,
  });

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
      .where(eq(schema.tasks.id, taskId));
  }

  return Response.json({ ok: true });
}
