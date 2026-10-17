import type Database from "better-sqlite3";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { DDL } from "./ddl";
import { DEMO_TASKS, DEMO_TOPICS, SUBJECTS, USERS } from "./seed-data";

/**
 * Creates the schema and a little sample content in a throwaway database.
 * Used only on serverless hosts, where a local SQLite file can't persist. It contains no personal data.
 */
export function bootstrapDemo(sqlite: Database.Database, db: BetterSQLite3Database<typeof schema>) {
  // Several workers can import this at once (Next builds in parallel), so take the write lock,
  // then check again inside it: only the first one seeds, the rest wait and skip.
  sqlite.transaction(() => seedIfEmpty(sqlite, db)).immediate();
}

function seedIfEmpty(sqlite: Database.Database, db: BetterSQLite3Database<typeof schema>) {
  sqlite.exec(DDL);
  const { c } = sqlite.prepare("select count(*) as c from users").get() as { c: number };
  if (c > 0) return;

  for (const u of USERS) {
    // Both profiles start onboarded so every serverless instance agrees; the onboarding tour is still open at /onboarding.
    const user = db.insert(schema.users).values({ name: u.name, slug: u.slug, onboardingComplete: true }).returning().get();

    const subjectIds = new Map<string, string>();
    SUBJECTS.forEach((s, i) => {
      const row = db
        .insert(schema.subjects)
        .values({
          userId: user.id,
          name: s.name,
          color: s.color,
          icon: s.icon,
          priority: s.priority,
          targetHoursPerWeek: s.targetHoursPerWeek,
          description: s.description,
          recurringRequirements: s.recurringRequirements,
          order: i,
        })
        .returning()
        .get();
      subjectIds.set(s.name, row.id);
    });

    for (const t of DEMO_TOPICS) {
      t.names.forEach((name, order) => {
        db.insert(schema.topics).values({ subjectId: subjectIds.get(t.subject)!, name, order }).run();
      });
    }
    for (const t of DEMO_TASKS) {
      db.insert(schema.tasks)
        .values({
          userId: user.id,
          subjectId: subjectIds.get(t.subject) ?? null,
          title: t.title,
          taskType: t.taskType,
          priority: t.priority,
          estimatedMinutes: t.minutes,
          source: "DEMO",
        })
        .run();
    }
  }
}
