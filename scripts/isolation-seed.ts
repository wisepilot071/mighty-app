/**
 * Test fixture for scripts/isolation-test.mjs. Creates four students (one of them hidden from classmates) with their own sessions and data in a throwaway
 * PGlite database and writes the ids and session cookies to a JSON file.
 *
 *   PGLITE_DIR=<tmp dir> npx tsx scripts/isolation-seed.ts <out.json>
 */
import fs from "fs";
import { closeDb, db, dbReady, schema } from "../lib/db";
import { randomToken, sha256 } from "../lib/crypto";

async function student(label: string, hidden = false) {
  const [user] = await db
    .insert(schema.users)
    .values({ name: `Student ${label}`, slug: `s-${randomToken(9)}`, nexusEnrollmentNo: `TEST_${label}_${randomToken(4)}`, onboardingComplete: true, showInDirectory: !hidden })
    .returning();
  const cookie = randomToken(32);
  await db.insert(schema.sessions).values({ id: sha256(cookie), userId: user.id, expiresAt: new Date(Date.now() + 86400e3).toISOString() });
  const expiredCookie = randomToken(32);
  await db.insert(schema.sessions).values({ id: sha256(expiredCookie), userId: user.id, expiresAt: new Date(Date.now() - 1000).toISOString() });
  const [subject] = await db.insert(schema.subjects).values({ userId: user.id, name: `${label} secret subject`, priority: "P2" }).returning();
  const [topic] = await db.insert(schema.topics).values({ subjectId: subject.id, name: `${label} secret topic` }).returning();
  const [task] = await db.insert(schema.tasks).values({ userId: user.id, subjectId: subject.id, topicId: topic.id, title: `${label} secret task`, deadline: "2099-01-01" }).returning();
  const [event] = await db.insert(schema.calendarEvents).values({ userId: user.id, date: "2099-01-01", title: `${label} secret event`, startTime: "10:00", endTime: "11:00", confirmed: false }).returning();
  return { id: user.id, slug: user.slug, cookie, expiredCookie, sessionHash: sha256(cookie), subjectId: subject.id, topicId: topic.id, taskId: task.id, eventId: event.id, subjectName: subject.name, taskTitle: task.title };
}

async function main() {
  const out = process.argv[2];
  if (!out) throw new Error("usage: isolation-seed.ts <out.json>");
  await dbReady();
  const a = await student("A");
  const b = await student("B");
  const c = await student("C", true); // hides themselves from classmates
  const d = await student("D"); // an unrelated classmate
  fs.writeFileSync(out, JSON.stringify({ a, b, c, d }, null, 2));
  await closeDb();
  console.log("seeded four students ->", out);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
