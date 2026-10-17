import { desc, eq, or } from "drizzle-orm";
import { requireCurrentUser, getOtherUser } from "@/lib/current-user";
import { db, schema } from "@/lib/db";
import { getDuoSnapshot } from "@/lib/data";

export async function GET() {
  const user = await requireCurrentUser();
  const other = await getOtherUser(user.id);

  const me = await getDuoSnapshot(user.id);
  const them = other ? await getDuoSnapshot(other.id) : null;

  const messages = other
    ? await db
        .select()
        .from(schema.duoMessages)
        .where(or(eq(schema.duoMessages.fromUserId, user.id), eq(schema.duoMessages.toUserId, user.id)))
        .orderBy(desc(schema.duoMessages.createdAt))
        .limit(20)
    : [];

  return Response.json({
    me: { ...me, name: user.name },
    them: them ? { ...them, name: other!.name } : null,
    messages,
  });
}

export async function POST(request: Request) {
  const user = await requireCurrentUser();
  const other = await getOtherUser(user.id);
  const body = await request.json();

  const [created] = await db
    .insert(schema.duoMessages)
    .values({
      fromUserId: user.id,
      toUserId: other?.id ?? null,
      type: body.type,
      taskId: body.taskId ?? null,
      message: body.message ?? null,
    })
    .returning();

  return Response.json({ message: created });
}
