import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

interface ConfirmedEvent {
  id: string;
  date: string;
  title: string;
  startTime: string;
  endTime: string;
  eventType: string;
  location?: string | null;
}

export async function POST(request: Request) {
  const { events }: { events: ConfirmedEvent[] } = await request.json();

  for (const e of events) {
    await db
      .update(schema.calendarEvents)
      .set({
        date: e.date,
        title: e.title,
        startTime: e.startTime,
        endTime: e.endTime,
        eventType: e.eventType,
        location: e.location ?? null,
        confirmed: true,
      })
      .where(eq(schema.calendarEvents.id, e.id));
  }

  return Response.json({ ok: true, confirmed: events.length });
}
