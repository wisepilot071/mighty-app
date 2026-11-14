import { z } from "zod";
import { ownedSubject } from "@/lib/access";
import { db, schema } from "@/lib/db";
import { getTopics } from "@/lib/data";
import { authed } from "@/lib/http";
import { parseBody, text } from "@/lib/validate";

const Create = z.object({ name: text(120, 1), status: z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED"]).optional() });

export const GET = authed<{ id: string }>(async (_req, user, { params }) => {
  const subject = await ownedSubject(user.id, params.id);
  return Response.json({ topics: await getTopics(user.id, subject.id) });
});

export const POST = authed<{ id: string }>(async (req, user, { params }) => {
  const subject = await ownedSubject(user.id, params.id);
  const body = await parseBody(req, Create);
  const [created] = await db.insert(schema.topics).values({ subjectId: subject.id, name: body.name, status: body.status ?? "NOT_STARTED", order: 99 }).returning();
  return Response.json({ topic: created });
});
