import { requireCurrentUser } from "@/lib/current-user";
import { getEventsForDate, getCandidateTasksForDate } from "@/lib/data";
import { computeCapacity, pickNow } from "@/lib/scheduler";
import { todayISO, nowHHMM } from "@/lib/time";

export async function GET(request: Request) {
  const user = await requireCurrentUser();
  const date = todayISO();
  const now = nowHHMM();
  const url = new URL(request.url);
  const excludeIds = url.searchParams.getAll("exclude");

  const events = await getEventsForDate(user.id, date);
  const capacity = computeCapacity({
    earliestStudyStart: user.earliestStudyStart,
    dailyEndTime: user.dailyEndTime,
    protectedBreaks: user.protectedBreaks,
    events: events.map((e) => ({ title: e.title, startTime: e.startTime, endTime: e.endTime })),
    bufferPercent: user.bufferPercent,
    now,
  });

  const tasks = (await getCandidateTasksForDate(user.id, date)).filter(
    (t) => t.estimatedMinutes > 0 && !excludeIds.includes(t.id)
  );

  const pick = pickNow({ tasks, minutesAvailable: capacity.usableMinutes, todayISODate: date });

  return Response.json({
    pick,
    minutesAvailable: capacity.usableMinutes,
    windowEnd: capacity.windowEnd,
  });
}
