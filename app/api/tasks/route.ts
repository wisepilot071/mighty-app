import { eq, and, desc } from "drizzle-orm";
import { requireCurrentUser } from "@/lib/current-user";
import { db, schema } from "@/lib/db";
import { shouldSuggestBreakdown, suggestBreakdown } from "@/lib/breakdown";

export async function GET(request: Request) {
  const user = await requireCurrentUser();
  const url = new URL(request.url);
  const status = url.searchParams.get("status");

  const conditions = [eq(schema.tasks.userId, user.id)];
  if (status) conditions.push(eq(schema.tasks.status, status));

  const tasks = await db
    .select({
      task: schema.tasks,
      subjectName: schema.subjects.name,
      subjectColor: schema.subjects.color,
    })
    .from(schema.tasks)
    .leftJoin(schema.subjects, eq(schema.tasks.subjectId, schema.subjects.id))
    .where(and(...conditions))
    .orderBy(desc(schema.tasks.createdAt));

  return Response.json({ tasks });
}

export async function POST(request: Request) {
  const user = await requireCurrentUser();
  const body = await request.json();

  const estimatedMinutes = body.estimatedMinutes ?? 30;

  const [created] = await db
    .insert(schema.tasks)
    .values({
      userId: user.id,
      subjectId: body.subjectId ?? null,
      topicId: body.topicId ?? null,
      title: body.title,
      description: body.description ?? null,
      taskType: body.taskType ?? "PRACTICE",
      priority: body.priority ?? "P2",
      estimatedMinutes,
      deadline: body.deadline ?? null,
      source: body.source ?? "MANUAL",
    })
    .returning();

  let subjectName: string | null = null;
  if (created.subjectId) {
    const subject = await db.select().from(schema.subjects).where(eq(schema.subjects.id, created.subjectId)).get();
    subjectName = subject?.name ?? null;
  }

  const breakdownSuggestion = shouldSuggestBreakdown(estimatedMinutes)
    ? suggestBreakdown(subjectName ?? created.title, estimatedMinutes)
    : null;

  return Response.json({ task: created, breakdownSuggestion });
}
