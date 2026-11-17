import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { authed, HttpError } from "@/lib/http";
import { buildWeek } from "@/lib/hourplan";
import { todayISO } from "@/lib/time";
import { hhmm, isoDate, parseBody } from "@/lib/validate";

const Body = z.object({ date: isoDate, start: hhmm });

/** An hour that went by without the study being done: move it to the next free hour left today (never lunch or a class). */
export const POST = authed(async (req, user) => {
  const body = await parseBody(req, Body, 1000);
  if (body.date !== todayISO()) throw new HttpError(400, "Only today's hours can be moved.");
  const where = and(eq(schema.planHours.userId, user.id), eq(schema.planHours.date, body.date), eq(schema.planHours.start, body.start));
  const [row] = await db.select().from(schema.planHours).where(where).limit(1);
  if (!row) throw new HttpError(404, "Not found");
  const day = (await buildWeek(user)).days[0];
  const slot = day.slots.find((s) => s.kind === "free" && !s.past && !s.mine && s.start > body.start);
  if (!slot) throw new HttpError(409, "No free hour left today. Plan it for tomorrow instead.");
  await db.insert(schema.planHours).values({ userId: user.id, date: body.date, start: slot.start, end: slot.end, subjectId: row.subjectId, note: row.note, source: "MINE", done: false }).onConflictDoNothing();
  await db.delete(schema.planHours).where(where);
  return Response.json({ ok: true, movedTo: slot.start });
});
