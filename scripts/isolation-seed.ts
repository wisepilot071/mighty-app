/**
 * Test fixture for scripts/isolation-test.mjs. Creates four students (one of them hidden from classmates) with their own sessions and data in a throwaway
 * PGlite database and writes the ids and session cookies to a JSON file.
 *
 *   PGLITE_DIR=<tmp dir> npx tsx scripts/isolation-seed.ts <out.json>
 */
import fs from "fs";
import { closeDb, db, dbReady, schema } from "../lib/db";
import { randomToken, sha256 } from "../lib/crypto";
import { hashPassword } from "../lib/password";

async function student(label: string, hidden = false) {
  const email = `student_${label.toLowerCase()}_${randomToken(4).toLowerCase()}@test.local`;
  const password = `pw-${randomToken(9)}`;
  const [user] = await db
    .insert(schema.users)
    .values({ name: `Student ${label}`, slug: `s-${randomToken(9)}`, nexusEnrollmentNo: `TEST_${label}_${randomToken(4)}`, onboardingComplete: true, showInDirectory: !hidden, nexusEmail: email, passwordHash: await hashPassword(password) })
    .returning();
  const cookie = randomToken(32);
  await db.insert(schema.sessions).values({ id: sha256(cookie), userId: user.id, expiresAt: new Date(Date.now() + 86400e3).toISOString() });
  const expiredCookie = randomToken(32);
  await db.insert(schema.sessions).values({ id: sha256(expiredCookie), userId: user.id, expiresAt: new Date(Date.now() - 1000).toISOString() });
  const [subject] = await db.insert(schema.subjects).values({ userId: user.id, name: `${label} secret subject`, priority: "P2" }).returning();
  const [topic] = await db.insert(schema.topics).values({ subjectId: subject.id, name: `${label} secret topic` }).returning();
  const [task] = await db.insert(schema.tasks).values({ userId: user.id, subjectId: subject.id, topicId: topic.id, title: `${label} secret task`, deadline: "2099-01-01" }).returning();
  const [event] = await db.insert(schema.calendarEvents).values({ userId: user.id, date: "2099-01-01", title: `${label} secret event`, startTime: "10:00", endTime: "11:00", confirmed: false }).returning();
  // a Nexus course this student has, with one finished set of class notes
  const courseId = `course-${label}-${randomToken(4)}`;
  await db.insert(schema.subjects).values({ userId: user.id, nexusCourseId: courseId, term: "Term 2", name: `${label} notes course`, priority: "P2" });
  const [note] = await db
    .insert(schema.classNotes)
    .values({
      recordingId: `rec-${label}-${randomToken(6)}`,
      courseId,
      courseTitle: `${label} notes course`,
      sessionTitle: "Session 1",
      sessionDate: "2099-01-01",
      youtubeUrl: "https://youtube.com/watch?v=aaaaaaaaaaa",
      status: "READY",
      notes: { title: `${label} class title`, recap: "A short recap of the class.", sections: [{ heading: "A topic", points: ["A point made in class."] }], keyTerms: [{ term: "Term", meaning: "Meaning" }], nextSteps: [], revisionQuestions: ["A question?"] },
      qualityScore: 90,
      qualityGrade: "Excellent",
    })
    .returning();
  return { id: user.id, email, password, courseId, noteId: note.id, slug: user.slug, cookie, expiredCookie, sessionHash: sha256(cookie), subjectId: subject.id, topicId: topic.id, taskId: task.id, eventId: event.id, subjectName: subject.name, taskTitle: task.title };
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
