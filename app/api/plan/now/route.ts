import { z } from "zod";
import { getCandidateTasksForDate, getEventsForDate } from "@/lib/data";
import { authed, HttpError } from "@/lib/http";
import { computeCapacity, pickNow } from "@/lib/scheduler";
import { nowHHMM, todayISO, withLunch } from "@/lib/time";

export const GET = authed(async (req, user) => {
  const date = todayISO();
  const now = nowHHMM();
  const parsed = z.array(z.string().max(64)).max(100).safeParse(new URL(req.url).searchParams.getAll("exclude"));
  if (!parsed.success) throw new HttpError(400, "Invalid query");
  const excludeIds = parsed.data;

  const events = await getEventsForDate(user.id, date);
  const capacity = computeCapacity({
    earliestStudyStart: user.earliestStudyStart,
    dailyEndTime: user.dailyEndTime,
    protectedBreaks: withLunch(user.protectedBreaks),
    events: events.map((e) => ({ title: e.title, startTime: e.startTime, endTime: e.endTime })),
    bufferPercent: user.bufferPercent,
    now,
  });

  const tasks = (await getCandidateTasksForDate(user.id, date)).filter((t) => t.estimatedMinutes > 0 && !excludeIds.includes(t.id));
  const pick = pickNow({ tasks, minutesAvailable: capacity.usableMinutes, todayISODate: date });

  return Response.json({ pick, minutesAvailable: capacity.usableMinutes, windowEnd: capacity.windowEnd });
});
