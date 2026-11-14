import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getSubjects } from "@/lib/data";
import { authed } from "@/lib/http";
import { color, parseBody, priority, text } from "@/lib/validate";

const Create = z.object({
  name: text(80, 1),
  color: color.optional(),
  icon: text(30).optional(),
  priority: priority.optional(),
  targetHoursPerWeek: z.number().min(0).max(60).optional(),
  description: text(500).nullable().optional(),
  recurringRequirements: z.array(text(160)).max(12).optional(),
});

export const GET = authed(async (_req, user) => Response.json({ subjects: await getSubjects(user.id) }));

export const POST = authed(async (req, user) => {
  const body = await parseBody(req, Create);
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
      order: 99,
    })
    .returning();
  return Response.json({ subject: created });
});
