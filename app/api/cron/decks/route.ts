import { and, eq, ilike } from "drizzle-orm";
import { z } from "zod";
import { db, dbReady, schema } from "@/lib/db";
import { jobAuthorised } from "@/lib/notes/secret";

/**
 * Attaches the text of a slide deck to one class (scripts/notes-deck.ts --push reads the PDF and sends its text).
 * Nexus only gives a deck's file name, so decks come in this way. A class whose notes are not written yet gets them
 * written with the deck; a class that already has notes is queued to be written again.
 */
const Body = z.object({
  course: z.string().trim().min(2).max(120),
  session: z.string().trim().min(1).max(120),
  deckName: z.string().trim().min(1).max(200),
  deckText: z.string().min(200).max(90_000),
});

const esc = (s: string) => s.replace(/[\\%_]/g, "\\$&");

export async function POST(req: Request) {
  if (!jobAuthorised(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  await dbReady();
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(JSON.parse(await req.text()));
  } catch {
    return Response.json({ error: "Invalid deck" }, { status: 400 });
  }
  const rows = await db
    .select({ id: schema.classNotes.id, course: schema.classNotes.courseTitle, session: schema.classNotes.sessionTitle })
    .from(schema.classNotes)
    .where(and(ilike(schema.classNotes.courseTitle, `%${esc(body.course)}%`), ilike(schema.classNotes.sessionTitle, `%${esc(body.session)}%`)));
  if (rows.length !== 1) return Response.json({ error: rows.length ? `That matches ${rows.length} classes. Be more specific.` : "No class matches that course and session.", matches: rows.map((r) => `${r.course} / ${r.session}`) }, { status: 404 });
  await db
    .update(schema.classNotes)
    .set({ deckText: body.deckText, deckName: body.deckName, status: "PENDING", attempts: 0, nextAttemptAt: null, lastError: null, workingSince: null, updatedAt: new Date().toISOString() })
    .where(eq(schema.classNotes.id, rows[0].id));
  return Response.json({ ok: true, class: `${rows[0].course} / ${rows[0].session}` });
}
