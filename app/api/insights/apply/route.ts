import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { authed } from "@/lib/http";
import { buildInsights } from "@/lib/insights";

const AREA_TO_TYPE = (skill: string) => (/record|role-play|explain/i.test(skill) ? "SPEAKING" : "PRACTICE");

/** Turns this student's suggested practice slots into planned tasks. */
export const POST = authed(async (_req, user) => {
  const { practice } = await buildInsights(user.id);
  const subjects = await db.select().from(schema.subjects).where(eq(schema.subjects.userId, user.id));
  let added = 0;
  for (const p of practice) {
    const title = `${p.area}: ${p.skill}`;
    const marker = `practice:${p.date}:${p.area}:${p.skill}`;
    const [dup] = await db.select({ id: schema.tasks.id }).from(schema.tasks).where(and(eq(schema.tasks.userId, user.id), eq(schema.tasks.description, marker))).limit(1);
    if (dup) continue;
    await db.insert(schema.tasks).values({
      userId: user.id,
      subjectId: subjects.find((s) => s.name === p.area)?.id ?? null,
      title,
      description: marker,
      taskType: AREA_TO_TYPE(p.skill),
      priority: "P1",
      estimatedMinutes: p.minutes,
      deadline: p.date,
      scheduledDate: p.date,
      scheduledStart: p.start,
      scheduledEnd: p.end,
      source: "INSIGHTS",
    });
    added++;
  }
  return Response.json({ ok: true, added });
});
