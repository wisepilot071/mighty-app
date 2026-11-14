import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { authed } from "@/lib/http";
import { eventType, hhmm, isoDate, parseBody, text } from "@/lib/validate";

const Body = z.object({
  events: z
    .array(z.object({ id: z.string().max(64), date: isoDate, title: text(160, 1), startTime: hhmm, endTime: hhmm, eventType, location: text(160).nullable().optional() }))
    .max(200),
});

export const POST = authed(async (req, user) => {
  const { events } = await parseBody(req, Body);
  let confirmed = 0;
  for (const e of events) {
    // the user id in the WHERE clause means another student's event id matches nothing
    const rows = await db
      .update(schema.calendarEvents)
      .set({ date: e.date, title: e.title, startTime: e.startTime, endTime: e.endTime, eventType: e.eventType, location: e.location ?? null, confirmed: true })
      .where(and(eq(schema.calendarEvents.id, e.id), eq(schema.calendarEvents.userId, user.id)))
      .returning({ id: schema.calendarEvents.id });
    confirmed += rows.length;
  }
  return Response.json({ ok: true, confirmed });
});
