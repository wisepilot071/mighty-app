/**
 * Local check for exam-aware planning: gives a seeded student an exam (from an announcement) and a cohort-wide
 * exam (in their calendar), then the Plan and Home pages can be opened to see revision suggestions.
 *   PGLITE_DIR=<seeded dir> npx tsx scripts/exam-plan-check.ts <fixture.json>
 */
import fs from "fs";
import { eq } from "drizzle-orm";
import { closeDb, db, dbReady, schema } from "../lib/db";
import { setSnapshot } from "../lib/snapshot";
import { addDaysISO, todayISO } from "../lib/time";

async function main() {
  await dbReady();
  const fx = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const a = fx.a;
  const today = todayISO();
  await db.update(schema.users).set({ earliestStudyStart: "17:00", dailyEndTime: "22:00", currentTerm: null }).where(eq(schema.users.id, a.id));
  // two classes tomorrow, inside the grid, so planning over a class can be tried
  for (const [start, end, title] of [["10:00", "11:30", `${a.subjectName} with Prof`], ["17:00", "19:00", "ILS Building Time"]])
    await db.insert(schema.calendarEvents).values({ userId: a.id, date: addDaysISO(today, 1), title, startTime: start, endTime: end, eventType: "CLASS", source: "MESA", confirmed: true });
  await db.insert(schema.calendarEvents).values({ userId: a.id, date: addDaysISO(today, 6), title: "Mid Term Exam", startTime: "09:30", endTime: "20:00", eventType: "OTHER", source: "MESA", confirmed: true });
  await setSnapshot(a.id, {
    syncedAt: new Date().toISOString(),
    courses: [],
    attendance: [],
    grades: [],
    announcements: [{ id: "ann-1", title: "Exam notice", postedAt: new Date().toISOString() }],
    unsubmitted: [],
    announcementFacts: {
      "ann-1": [
        { announcementId: "ann-1", kind: "exam", title: `${a.subjectName} mid-term`, course: a.subjectName, date: addDaysISO(today, 2), time: null },
        { announcementId: "ann-1", kind: "deadline", title: "Deal Desk C01 and C02", course: null, date: addDaysISO(today, 1), time: "23:59" },
      ],
    },
  });
  console.log("exam data added for", a.subjectName);
  await closeDb();
}
main();
