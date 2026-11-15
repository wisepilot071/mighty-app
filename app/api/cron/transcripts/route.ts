import { jobAuthorised } from "@/lib/notes/secret";
import { and, eq, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { db, dbReady, schema } from "@/lib/db";

/**
 * For the caption helper (scripts/notes-helper.ts), which runs on an ordinary home or office connection where
 * YouTube hands out captions freely. It asks which classes still have no transcript and sends the captions back.
 * Only the holder of CRON_SECRET can call it, and all it can do is add a transcript to a class that has none.
 */
const authorised = jobAuthorised;

export async function GET(req: Request) {
  if (!authorised(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  await dbReady();
  const rows = await db
    .select({ id: schema.classNotes.id, youtubeUrl: schema.classNotes.youtubeUrl, course: schema.classNotes.courseTitle, session: schema.classNotes.sessionTitle, status: schema.classNotes.status })
    .from(schema.classNotes)
    .where(and(isNull(schema.classNotes.transcript), ne(schema.classNotes.status, "READY")));
  return Response.json({ classes: rows });
}

const Body = z.object({
  id: z.string().min(8).max(64),
  durationSec: z.number().int().min(60).max(6 * 3600),
  cues: z.array(z.object({ t: z.number().int().min(0).max(6 * 3600), text: z.string().min(1).max(600) })).min(20).max(20_000),
});

export async function POST(req: Request) {
  if (!authorised(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  await dbReady();
  const text = await req.text();
  if (text.length > 4_000_000) return Response.json({ error: "Too large" }, { status: 413 });
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(JSON.parse(text));
  } catch {
    return Response.json({ error: "Invalid transcript" }, { status: 400 });
  }
  const chars = body.cues.reduce((n, c) => n + c.text.length + 1, 0);
  const rows = await db
    .update(schema.classNotes)
    .set({ transcript: body.cues, transcriptSource: "captions", transcriptChars: chars, durationMin: Math.round(body.durationSec / 60), status: "PENDING", attempts: 0, nextAttemptAt: null, lastError: null, workingSince: null, updatedAt: new Date().toISOString() })
    .where(and(eq(schema.classNotes.id, body.id), isNull(schema.classNotes.transcript), ne(schema.classNotes.status, "READY")))
    .returning({ id: schema.classNotes.id });
  return Response.json({ saved: rows.length });
}
