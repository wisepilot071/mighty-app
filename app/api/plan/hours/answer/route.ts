import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { authed, HttpError } from "@/lib/http";
import { addDaysISO, nowHHMM, todayISO } from "@/lib/time";
import { hhmm, isoDate, parseBody } from "@/lib/validate";

const Body = z.object({ date: isoDate, start: hhmm, answer: z.enum(["done", "missed"]) });

/** The student's answer to "did you do it?" for a planned hour that is over. */
export const POST = authed(async (req, user) => {
  const body = await parseBody(req, Body, 1000);
  const today = todayISO();
  if (body.date > today || body.date < addDaysISO(today, -6)) throw new HttpError(400, "That hour can't be answered.");
  const where = and(eq(schema.planHours.userId, user.id), eq(schema.planHours.date, body.date), eq(schema.planHours.start, body.start));
  const [row] = await db.select().from(schema.planHours).where(where).limit(1);
  if (!row) throw new HttpError(404, "Not found");
  if (body.date === today && row.end > nowHHMM()) throw new HttpError(400, "That hour is not over yet.");
  await db.update(schema.planHours).set({ done: body.answer === "done", outcome: body.answer === "done" ? "DONE" : "MISSED", updatedAt: new Date().toISOString() }).where(where);
  return Response.json({ ok: true });
});
