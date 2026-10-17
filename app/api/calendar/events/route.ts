import { eq, and, gte, lte } from "drizzle-orm";
import { requireCurrentUser } from "@/lib/current-user";
import { db, schema } from "@/lib/db";
import { todayISO } from "@/lib/time";

export async function GET(request: Request) {
  const user = await requireCurrentUser();
  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? todayISO();
  const to = url.searchParams.get("to") ?? from;
  const includeUnconfirmed = url.searchParams.get("includeUnconfirmed") === "true";

  const conditions = [eq(schema.calendarEvents.userId, user.id), gte(schema.calendarEvents.date, from), lte(schema.calendarEvents.date, to)];
  const rows = await db
    .select()
    .from(schema.calendarEvents)
    .where(and(...conditions))
    .orderBy(schema.calendarEvents.date, schema.calendarEvents.startTime);

  const events = includeUnconfirmed ? rows : rows.filter((r) => r.confirmed);
  return Response.json({ events });
}

export async function POST(request: Request) {
  const user = await requireCurrentUser();
  const body = await request.json();
  const [created] = await db
    .insert(schema.calendarEvents)
    .values({
      userId: user.id,
      date: body.date,
      title: body.title,
      startTime: body.startTime,
      endTime: body.endTime,
      eventType: body.eventType ?? "OTHER",
      location: body.location ?? null,
      source: "MANUAL",
      confirmed: true,
    })
    .returning();
  return Response.json({ event: created });
}
