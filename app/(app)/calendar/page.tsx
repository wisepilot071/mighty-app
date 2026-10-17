import { getCurrentUser } from "@/lib/current-user";
import { getUnconfirmedEvents } from "@/lib/data";
import { db, schema } from "@/lib/db";
import { and, eq, gte } from "drizzle-orm";
import { todayISO } from "@/lib/time";
import { CalendarClient } from "@/components/CalendarClient";

export default async function CalendarPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const confirmed = await db
    .select()
    .from(schema.calendarEvents)
    .where(and(eq(schema.calendarEvents.userId, user.id), eq(schema.calendarEvents.confirmed, true), gte(schema.calendarEvents.date, todayISO())))
    .orderBy(schema.calendarEvents.date, schema.calendarEvents.startTime);

  const unconfirmed = await getUnconfirmedEvents(user.id);

  return <CalendarClient confirmed={confirmed} unconfirmed={unconfirmed} />;
}
