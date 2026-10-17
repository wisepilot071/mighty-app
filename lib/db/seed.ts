import { db, schema } from "./index";
import { eq } from "drizzle-orm";

import { USERS, SUBJECTS } from "./seed-data";

async function seed() {
  for (const u of USERS) {
    const existing = await db.select().from(schema.users).where(eq(schema.users.slug, u.slug)).get();
    let userId: string;
    if (existing) {
      userId = existing.id;
      console.log(`User ${u.name} already exists, skipping user creation.`);
    } else {
      const [created] = await db
        .insert(schema.users)
        .values({ name: u.name, slug: u.slug })
        .returning();
      userId = created.id;
      console.log(`Created user ${u.name}`);
    }

    const existingSubjects = await db
      .select()
      .from(schema.subjects)
      .where(eq(schema.subjects.userId, userId));

    if (existingSubjects.length > 0) {
      console.log(`  Subjects already seeded for ${u.name}, skipping.`);
      continue;
    }

    for (let i = 0; i < SUBJECTS.length; i++) {
      const s = SUBJECTS[i];
      await db.insert(schema.subjects).values({
        userId,
        name: s.name,
        color: s.color,
        icon: s.icon,
        priority: s.priority,
        targetHoursPerWeek: s.targetHoursPerWeek,
        description: s.description,
        recurringRequirements: s.recurringRequirements,
        order: i,
      });
    }
    console.log(`  Seeded ${SUBJECTS.length} subjects for ${u.name}`);
  }
}

seed()
  .then(() => {
    console.log("Seed complete.");
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
