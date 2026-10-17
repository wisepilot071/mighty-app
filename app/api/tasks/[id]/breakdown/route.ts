import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireCurrentUser } from "@/lib/current-user";
import type { BreakdownStep } from "@/lib/breakdown";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireCurrentUser();
  const { steps }: { steps: BreakdownStep[] } = await req.json();

  const parent = await db.select().from(schema.tasks).where(eq(schema.tasks.id, id)).get();
  if (!parent) return Response.json({ error: "Not found" }, { status: 404 });

  await db.update(schema.tasks).set({ status: "BLOCKED", updatedAt: new Date().toISOString() }).where(eq(schema.tasks.id, id));

  const children = [];
  for (const step of steps) {
    const [created] = await db
      .insert(schema.tasks)
      .values({
        userId: user.id,
        subjectId: parent.subjectId,
        topicId: parent.topicId,
        title: step.title,
        taskType: step.taskType,
        priority: parent.priority,
        estimatedMinutes: step.estimatedMinutes,
        deadline: parent.deadline,
        source: "BREAKDOWN",
        parentTaskId: parent.id,
      })
      .returning();
    children.push(created);
  }

  return Response.json({ children });
}
