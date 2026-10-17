import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

const ALLOWED = ["title", "date", "startTime", "endTime", "eventType", "location", "confirmed"] as const;

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const patch: Record<string, unknown> = {};
  for (const key of ALLOWED) {
    if (key in body) patch[key] = body[key];
  }
  const [updated] = await db.update(schema.calendarEvents).set(patch).where(eq(schema.calendarEvents.id, id)).returning();
  return Response.json({ event: updated });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await db.delete(schema.calendarEvents).where(eq(schema.calendarEvents.id, id));
  return Response.json({ ok: true });
}
