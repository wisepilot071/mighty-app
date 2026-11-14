import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { authed } from "@/lib/http";
import { buildPlanForDate } from "@/lib/plan";
import { todayISO } from "@/lib/time";
import { hhmm, isoDate, parseBody, parseQuery, planMode } from "@/lib/validate";

export const GET = authed(async (req, user) => {
  const q = parseQuery(new URL(req.url), z.object({ date: isoDate.optional(), now: hhmm.optional(), mode: planMode.optional() }));
  const date = q.date ?? todayISO();
  const plan = await buildPlanForDate(user, date, { now: q.now, mode: q.mode });
  return Response.json({ plan, date });
});

const Accept = z.object({
  date: isoDate.optional(),
  scheduled: z.array(z.object({ taskId: z.string().max(64), start: hhmm, end: hhmm })).max(200),
});

export const POST = authed(async (req, user) => {
  const body = await parseBody(req, Accept);
  const date = body.date ?? todayISO();

  const firstSeen = new Map<string, { start: string; end: string; order: number }>();
  body.scheduled.forEach((block, idx) => {
    const existing = firstSeen.get(block.taskId);
    if (!existing) firstSeen.set(block.taskId, { start: block.start, end: block.end, order: idx });
    else existing.end = block.end;
  });

  let accepted = 0;
  for (const [taskId, info] of firstSeen) {
    // the user id in the WHERE clause means another student's task id simply matches nothing
    const rows = await db
      .update(schema.tasks)
      .set({ scheduledDate: date, scheduledStart: info.start, scheduledEnd: info.end, order: info.order, updatedAt: new Date().toISOString() })
      .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.userId, user.id)))
      .returning({ id: schema.tasks.id });
    accepted += rows.length;
  }
  return Response.json({ ok: true, accepted });
});
