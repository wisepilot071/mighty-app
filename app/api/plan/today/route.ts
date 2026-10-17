import { requireCurrentUser } from "@/lib/current-user";
import { buildPlanForDate } from "@/lib/plan";
import { todayISO } from "@/lib/time";
import type { PlanMode } from "@/lib/types";
import { db, schema } from "@/lib/db";
import { eq } from "drizzle-orm";

export async function GET(request: Request) {
  const user = await requireCurrentUser();
  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? todayISO();
  const now = url.searchParams.get("now") ?? undefined;
  const mode = (url.searchParams.get("mode") as PlanMode | null) ?? undefined;

  const plan = await buildPlanForDate(user, date, { now, mode });
  return Response.json({ plan, date });
}

export async function POST(request: Request) {
  await requireCurrentUser();
  const body = await request.json();
  const date: string = body.date ?? todayISO();
  const scheduled: { taskId: string; start: string; end: string }[] = body.scheduled ?? [];

  const firstSeen = new Map<string, { start: string; end: string; order: number }>();
  scheduled.forEach((block, idx) => {
    const existing = firstSeen.get(block.taskId);
    if (!existing) {
      firstSeen.set(block.taskId, { start: block.start, end: block.end, order: idx });
    } else {
      existing.end = block.end;
    }
  });

  for (const [taskId, info] of firstSeen) {
    await db
      .update(schema.tasks)
      .set({
        scheduledDate: date,
        scheduledStart: info.start,
        scheduledEnd: info.end,
        order: info.order,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.tasks.id, taskId));
  }

  return Response.json({ ok: true, accepted: firstSeen.size });
}
