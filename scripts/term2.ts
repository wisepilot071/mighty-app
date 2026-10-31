/**
 * Moves one profile onto the Term 2 subject set (lib/db/seed-data.ts) so the planner puts the focus subjects first.
 * Safe to re-run. Term 1 subjects with no open work are archived (not deleted); any that still have open work
 * stay visible at the lowest priority so nothing is lost.
 *
 *   npx tsx --env-file=.env scripts/term2.ts [slug]
 */
import { and, eq, or } from "drizzle-orm";
import { db, schema } from "../lib/db";
import { SUBJECTS } from "../lib/db/seed-data";
import { getUserId } from "../lib/digest";

const slug = process.argv[2] ?? "sagar";
const userId = getUserId(slug);
if (!userId) throw new Error(`No profile called "${slug}"`);

const existing = db.select().from(schema.subjects).where(eq(schema.subjects.userId, userId)).all();
const keep = new Set(SUBJECTS.map((s) => s.name));

SUBJECTS.forEach((s, order) => {
  const values = {
    color: s.color,
    icon: s.icon,
    priority: s.priority,
    targetHoursPerWeek: s.targetHoursPerWeek,
    description: s.description,
    recurringRequirements: s.recurringRequirements,
    order,
    archived: false,
    updatedAt: new Date().toISOString(),
  };
  const row = existing.find((e) => e.name === s.name);
  if (row) {
    db.update(schema.subjects).set(values).where(eq(schema.subjects.id, row.id)).run();
    console.log(`updated  ${s.priority} ${s.name}`);
  } else {
    db.insert(schema.subjects).values({ userId, name: s.name, ...values }).run();
    console.log(`added    ${s.priority} ${s.name}`);
  }
});

existing
  .filter((e) => !keep.has(e.name))
  .forEach((e, i) => {
    const open = db
      .select({ id: schema.tasks.id })
      .from(schema.tasks)
      .where(and(eq(schema.tasks.subjectId, e.id), or(eq(schema.tasks.status, "NOT_STARTED"), eq(schema.tasks.status, "IN_PROGRESS"))))
      .all().length;
    if (open === 0) {
      db.update(schema.subjects).set({ archived: true, updatedAt: new Date().toISOString() }).where(eq(schema.subjects.id, e.id)).run();
      console.log(`archived ${e.name}`);
    } else {
      db.update(schema.subjects).set({ priority: "P3", order: 50 + i, updatedAt: new Date().toISOString() }).where(eq(schema.subjects.id, e.id)).run();
      console.log(`kept     ${e.name} at P3 (${open} open tasks)`);
    }
  });
