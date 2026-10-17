import { requireCurrentUser } from "@/lib/current-user";
import { getSubjects } from "@/lib/data";
import { db, schema } from "@/lib/db";

export async function GET() {
  const user = await requireCurrentUser();
  const subjects = await getSubjects(user.id);
  return Response.json({ subjects });
}

export async function POST(request: Request) {
  const user = await requireCurrentUser();
  const body = await request.json();
  const [created] = await db
    .insert(schema.subjects)
    .values({
      userId: user.id,
      name: body.name,
      color: body.color ?? "#6366f1",
      icon: body.icon ?? "book",
      priority: body.priority ?? "P2",
      targetHoursPerWeek: body.targetHoursPerWeek ?? 2,
      description: body.description ?? null,
      recurringRequirements: body.recurringRequirements ?? [],
      order: body.order ?? 99,
    })
    .returning();
  return Response.json({ subject: created });
}
