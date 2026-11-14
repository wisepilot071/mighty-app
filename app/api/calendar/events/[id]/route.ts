import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ownedEvent } from "@/lib/access";
import { db, schema } from "@/lib/db";
import { authed } from "@/lib/http";
import { eventType, hhmm, isoDate, parseBody, text } from "@/lib/validate";

const Patch = z
  .object({ title: text(160, 1), date: isoDate, startTime: hhmm, endTime: hhmm, eventType, location: text(160).nullable(), confirmed: z.boolean() })
  .partial();

export const PATCH = authed<{ id: string }>(async (req, user, { params }) => {
  const event = await ownedEvent(user.id, params.id);
  const patch = await parseBody(req, Patch);
  const [updated] = await db
    .update(schema.calendarEvents)
    .set(patch)
    .where(and(eq(schema.calendarEvents.id, event.id), eq(schema.calendarEvents.userId, user.id)))
    .returning();
  return Response.json({ event: updated });
});

export const DELETE = authed<{ id: string }>(async (_req, user, { params }) => {
  const event = await ownedEvent(user.id, params.id);
  await db.delete(schema.calendarEvents).where(and(eq(schema.calendarEvents.id, event.id), eq(schema.calendarEvents.userId, user.id)));
  return Response.json({ ok: true });
});
