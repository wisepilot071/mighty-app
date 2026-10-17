import { computeCapacity, generateDailyPlan, type PlanResult } from "./scheduler";
import { getEventsForDate, getCandidateTasksForDate } from "./data";
import type { schema } from "./db";
import type { PlanMode } from "./types";

type UserRow = typeof schema.users.$inferSelect;

export async function buildPlanForDate(
  user: UserRow,
  dateISO: string,
  opts?: { now?: string; mode?: PlanMode }
): Promise<PlanResult> {
  const events = await getEventsForDate(user.id, dateISO);
  const capacity = computeCapacity({
    earliestStudyStart: user.earliestStudyStart,
    dailyEndTime: user.dailyEndTime,
    protectedBreaks: user.protectedBreaks,
    events: events.map((e) => ({ title: e.title, startTime: e.startTime, endTime: e.endTime })),
    bufferPercent: user.bufferPercent,
    now: opts?.now,
  });

  const tasks = await getCandidateTasksForDate(user.id, dateISO);

  return generateDailyPlan({
    capacity,
    tasks,
    todayISODate: dateISO,
    maxDailySubjects: user.maxDailySubjects,
    minBlockMinutes: user.minBlockMinutes,
    maxBlockMinutes: user.maxBlockMinutes,
    mode: opts?.mode,
  });
}
