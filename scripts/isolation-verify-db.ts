/**
 * After isolation-test.mjs: checks in the database that deleting student B erased every row of theirs and left A's.
 *   PGLITE_DIR=<same dir> npx tsx scripts/isolation-verify-db.ts <fixture.json>   (stop the test server first)
 */
import fs from "fs";
import { eq, inArray, or } from "drizzle-orm";
import { closeDb, db, dbReady, schema } from "../lib/db";

async function main() {
  const { a, b } = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  await dbReady();
  const count = async (rows: Promise<unknown[]>) => (await rows).length;
  const owned = (id: string) => ({
    user: count(db.select().from(schema.users).where(eq(schema.users.id, id))),
    sessions: count(db.select().from(schema.sessions).where(eq(schema.sessions.userId, id))),
    credentials: count(db.select().from(schema.nexusCredentials).where(eq(schema.nexusCredentials.userId, id))),
    snapshots: count(db.select().from(schema.nexusSnapshots).where(eq(schema.nexusSnapshots.userId, id))),
    subjects: count(db.select().from(schema.subjects).where(eq(schema.subjects.userId, id))),
    topics: count(db.select().from(schema.topics).where(inArray(schema.topics.subjectId, [id === a.id ? a.subjectId : b.subjectId]))),
    tasks: count(db.select().from(schema.tasks).where(eq(schema.tasks.userId, id))),
    events: count(db.select().from(schema.calendarEvents).where(eq(schema.calendarEvents.userId, id))),
    sessionsStudy: count(db.select().from(schema.studySessions).where(eq(schema.studySessions.userId, id))),
    logs: count(db.select().from(schema.learningLogs).where(eq(schema.learningLogs.userId, id))),
    revisions: count(db.select().from(schema.revisionItems).where(eq(schema.revisionItems.userId, id))),
  });
  const resolve = async (o: Record<string, Promise<number>>) => Object.fromEntries(await Promise.all(Object.entries(o).map(async ([k, v]) => [k, await v])));
  const bRows = (await resolve(owned(b.id))) as Record<string, number>;
  bRows.buddyLinks = (await db.select().from(schema.studyBuddies).where(or(eq(schema.studyBuddies.requesterId, b.id), eq(schema.studyBuddies.addresseeId, b.id)))).length;
  bRows.togetherJoins = (await db.select().from(schema.togetherJoins).where(eq(schema.togetherJoins.userId, b.id))).length;
  const aRows = (await resolve(owned(a.id))) as Record<string, number>;
  console.log("B after deletion:", JSON.stringify(bRows));
  console.log("A after B's deletion:", JSON.stringify(aRows));
  const bGone = Object.values(bRows).every((n) => n === 0);
  const aKept = aRows.user === 1 && aRows.subjects === 1 && aRows.topics === 1 && aRows.tasks >= 1 && aRows.events === 1;
  console.log(bGone ? "PASS  every row of B was erased (cascade)" : "FAIL  some of B's rows survived");
  console.log(aKept ? "PASS  A's data is intact" : "FAIL  A's data was touched");
  await closeDb();
  process.exit(bGone && aKept ? 0 : 1);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
