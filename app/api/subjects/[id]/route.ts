import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getTopics } from "@/lib/data";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const subject = await db.select().from(schema.subjects).where(eq(schema.subjects.id, id)).get();
  if (!subject) return Response.json({ error: "Not found" }, { status: 404 });
  const topics = await getTopics(id);
  const tasks = await db.select().from(schema.tasks).where(eq(schema.tasks.subjectId, id));
  return Response.json({ subject, topics, tasks });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const allowed = [
    "name",
    "color",
    "icon",
    "priority",
    "targetHoursPerWeek",
    "description",
    "recurringRequirements",
    "order",
    "archived",
  ] as const;
  const patch: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in body) patch[key] = body[key];
  }
  patch.updatedAt = new Date().toISOString();
  const [updated] = await db.update(schema.subjects).set(patch).where(eq(schema.subjects.id, id)).returning();
  return Response.json({ subject: updated });
}
