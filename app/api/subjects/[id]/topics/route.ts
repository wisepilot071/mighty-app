import { db, schema } from "@/lib/db";
import { getTopics } from "@/lib/data";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const topics = await getTopics(id);
  return Response.json({ topics });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const [created] = await db
    .insert(schema.topics)
    .values({
      subjectId: id,
      name: body.name,
      status: body.status ?? "NOT_STARTED",
      order: body.order ?? 99,
    })
    .returning();
  return Response.json({ topic: created });
}
