import { and, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { authed } from "@/lib/http";
import { todayISO } from "@/lib/time";
import { eventType, hhmm, isoDate, parseBody, parseQuery, text } from "@/lib/validate";

const Create = z.object({
  date: isoDate,
  title: text(160, 1),
  startTime: hhmm,
  endTime: hhmm,
  eventType: eventType.optional(),
  location: text(160).nullable().optional(),
});

export const GET = authed(async (req, user) => {
  const q = parseQuery(new URL(req.url), z.object({ from: isoDate.optional(), to: isoDate.optional(), includeUnconfirmed: z.enum(["true", "false"]).optional() }));
  const from = q.from ?? todayISO();
  const to = q.to ?? from;
  const rows = await db
    .select()
    .from(schema.calendarEvents)
    .where(and(eq(schema.calendarEvents.userId, user.id), gte(schema.calendarEvents.date, from), lte(schema.calendarEvents.date, to)))
    .orderBy(schema.calendarEvents.date, schema.calendarEvents.startTime);
  return Response.json({ events: q.includeUnconfirmed === "true" ? rows : rows.filter((r) => r.confirmed) });
});

export const POST = authed(async (req, user) => {
  const body = await parseBody(req, Create);
  const [created] = await db
    .insert(schema.calendarEvents)
    .values({ userId: user.id, date: body.date, title: body.title, startTime: body.startTime, endTime: body.endTime, eventType: body.eventType ?? "OTHER", location: body.location ?? null, source: "MANUAL", confirmed: true })
    .returning();
  return Response.json({ event: created });
});
