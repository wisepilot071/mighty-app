/**
 * Attaches a slide deck (PDF) to a class so its notes can use it, and queues the notes to be written again.
 *
 *   npx tsx scripts/notes-deck.ts --course "Economics" --session "Session 1" "C:/path/to/deck.pdf"
 *
 * The course is matched on part of its title and the session on part of its title (both ignore case). Uses the
 * database in DATABASE_URL, or the local one when that is not set. Nexus only exposes a deck's file name, so
 * decks are attached by hand like this.
 */
import fs from "fs";
import path from "path";
import { and, eq, ilike } from "drizzle-orm";
import { closeDb, db, dbReady, schema } from "../lib/db";
import { extractDeckText } from "../lib/notes/deck";
import { regenerateNote } from "../lib/notes/pipeline";

function arg(name: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : "";
}

async function main() {
  const course = arg("course");
  const session = arg("session");
  const file = process.argv[process.argv.length - 1];
  if (!course || !session || !file.toLowerCase().endsWith(".pdf")) throw new Error('usage: notes-deck.ts --course "Economics" --session "Session 1" <deck.pdf>');
  await dbReady();
  const esc = (s: string) => s.replace(/[\\%_]/g, "\\$&");
  const rows = await db
    .select({ id: schema.classNotes.id, status: schema.classNotes.status, course: schema.classNotes.courseTitle, session: schema.classNotes.sessionTitle })
    .from(schema.classNotes)
    .where(and(ilike(schema.classNotes.courseTitle, `%${esc(course)}%`), ilike(schema.classNotes.sessionTitle, `%${esc(session)}%`)));
  if (rows.length !== 1) throw new Error(rows.length ? `That matches ${rows.length} classes (${rows.map((r) => `${r.course} / ${r.session}`).join("; ")}). Be more specific.` : "No class matches that course and session.");
  console.log(`reading ${path.basename(file)} for ${rows[0].course} / ${rows[0].session}...`);
  const text = await extractDeckText(fs.readFileSync(file));
  const finished = rows[0].status === "READY";
  await db
    .update(schema.classNotes)
    .set({ deckText: text, deckName: path.basename(file), ...(finished ? {} : { status: "PENDING", nextAttemptAt: null, attempts: 0, lastError: null }), updatedAt: new Date().toISOString() })
    .where(eq(schema.classNotes.id, rows[0].id));
  console.log(`attached ${text.length} characters of slides.`);
  if (finished) {
    // the students' current notes stay up until a better set is ready
    const r = await regenerateNote(rows[0].id, (m) => console.log("  " + m));
    console.log(r.replaced ? `notes rewritten using the deck: ${r.before} -> ${r.after}` : `kept the existing notes (${r.before}); the new set scored ${r.after}`);
  } else {
    console.log("The notes will be written with it on the next run.");
  }
  await closeDb();
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
