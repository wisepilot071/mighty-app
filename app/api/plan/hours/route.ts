import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { authed, HttpError } from "@/lib/http";
import { findOwnedSubject } from "@/lib/access";
import { buildWeek, PLAN_DAYS, validSlot } from "@/lib/hourplan";
import { addDaysISO, nowHHMM, toHHMM, toMinutes, todayISO } from "@/lib/time";
import { hhmm, isoDate, parseBody } from "@/lib/validate";

function checkDate(date: string) {
  const today = todayISO();
  if (date < today || date > addDaysISO(today, PLAN_DAYS - 1)) throw new HttpError(400, "You can plan today and the next six days.");
}

const Save = z.object({
  date: isoDate,
  start: hhmm,
  subjectId: z.string().max(64).nullable().optional(),
  note: z.string().trim().max(240).optional(),
  done: z.boolean().optional(),
});

/** Write, change, tick off or clear one hour of the student's own plan. */
export const PUT = authed(async (req, user) => {
  const body = await parseBody(req, Save, 4000);
  checkDate(body.date);
  if (!validSlot(user, body.start)) throw new HttpError(400, "That isn't an hour you can plan.");
  const where = and(eq(schema.planHours.userId, user.id), eq(schema.planHours.date, body.date), eq(schema.planHours.start, body.start));
  const [existing] = await db.select().from(schema.planHours).where(where).limit(1);

  // an hour can only be ticked off once it is over
  if (body.done === true && !(body.date < todayISO() || (body.date === todayISO() && toHHMM(Math.min(toMinutes(body.start) + 60, 1439)) <= nowHHMM()))) {
    throw new HttpError(400, "You can tick this off once the hour is over.");
  }

  // only a tick or untick
  if (body.done !== undefined && body.note === undefined && body.subjectId === undefined) {
    if (!existing) throw new HttpError(404, "Not found");
    await db.update(schema.planHours).set({ done: body.done, outcome: body.done ? "DONE" : null, updatedAt: new Date().toISOString() }).where(where);
    return Response.json({ ok: true });
  }

  const note = body.note ?? "";
  const subjectId = body.subjectId ? ((await findOwnedSubject(user.id, body.subjectId))?.id ?? null) : null;
  if (body.subjectId && !subjectId) throw new HttpError(404, "Not found");
  if (!note && !subjectId) {
    await db.delete(schema.planHours).where(where);
    return Response.json({ ok: true, cleared: true });
  }
  const values = { subjectId, note, source: "MINE", done: body.done ?? existing?.done ?? false, outcome: (body.done ?? existing?.done) ? "DONE" : null, updatedAt: new Date().toISOString() };
  if (existing) await db.update(schema.planHours).set(values).where(where);
  else await db.insert(schema.planHours).values({ userId: user.id, date: body.date, start: body.start, end: toHHMM(Math.min(toMinutes(body.start) + 60, 1439)), ...values }).onConflictDoNothing();
  return Response.json({ ok: true });
});

const Accept = z.object({ date: isoDate, start: hhmm.optional() });

/**
 * Take the suggestion: for one hour, or for every free hour of a day that the student has not planned yet. The
 * suggestion is worked out again here, so nothing the browser sends is trusted.
 */
export const POST = authed(async (req, user) => {
  const body = await parseBody(req, Accept, 2000);
  checkDate(body.date);
  const week = await buildWeek(user);
  const day = week.days.find((d) => d.date === body.date);
  if (!day) throw new HttpError(404, "Not found");
  const take = day.slots.filter((s) => s.suggestion && !s.mine && (!body.start || s.start === body.start));
  if (take.length) {
    await db
      .insert(schema.planHours)
      .values(take.map((s) => ({ userId: user.id, date: body.date, start: s.start, end: s.end, subjectId: s.suggestion!.subjectId, note: s.suggestion!.note, source: "SUGGESTED" })))
      .onConflictDoNothing();
  }
  return Response.json({ ok: true, added: take.length });
});

const Clear = z.object({ date: isoDate });

/** Clear the student's whole plan for one day. */
export const DELETE = authed(async (req, user) => {
  const body = await parseBody(req, Clear, 1000);
  checkDate(body.date);
  await db.delete(schema.planHours).where(and(eq(schema.planHours.userId, user.id), eq(schema.planHours.date, body.date)));
  return Response.json({ ok: true });
});
