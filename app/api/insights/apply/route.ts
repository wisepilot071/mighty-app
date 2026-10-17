import { and, eq } from "drizzle-orm";
import { requireCurrentUser } from "@/lib/current-user";
import { db, schema } from "@/lib/db";
import { buildInsights } from "@/lib/insights";

const AREA_TO_TYPE = (skill: string) => (/record|role-play|explain/i.test(skill) ? "SPEAKING" : "PRACTICE");

export async function POST() {
  const user = await requireCurrentUser();
  const { practice } = buildInsights(user.id);
  const subjects = db.select().from(schema.subjects).where(eq(schema.subjects.userId, user.id)).all();
  let added = 0;
  for (const p of practice) {
    const title = `${p.area}: ${p.skill}`;
    const marker = `practice:${p.date}:${p.area}:${p.skill}`;
    const dup = db.select().from(schema.tasks).where(and(eq(schema.tasks.userId, user.id), eq(schema.tasks.description, marker))).get();
    if (dup) continue;
    db.insert(schema.tasks)
      .values({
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
      })
      .run();
    added++;
  }
  return Response.json({ ok: true, added });
}
