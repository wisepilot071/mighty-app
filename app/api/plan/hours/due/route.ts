import { and, eq, gte, isNull, lte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { authed } from "@/lib/http";
import { addDaysISO, nowHHMM, todayISO } from "@/lib/time";

/** The planned study hours (never classes) whose time is over and that the student has not said yet whether they did. */
export const GET = authed(async (_req, user) => {
  const today = todayISO();
  const now = nowHHMM();
  const rows = await db
    .select({ id: schema.planHours.id, date: schema.planHours.date, start: schema.planHours.start, end: schema.planHours.end, note: schema.planHours.note, subject: schema.subjects.name })
    .from(schema.planHours)
    .leftJoin(schema.subjects, eq(schema.subjects.id, schema.planHours.subjectId))
    .where(and(eq(schema.planHours.userId, user.id), eq(schema.planHours.done, false), isNull(schema.planHours.outcome), gte(schema.planHours.date, addDaysISO(today, -6)), lte(schema.planHours.date, today)));
  const due = rows.filter((r) => r.date < today || r.end <= now).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return Response.json({ due });
});
