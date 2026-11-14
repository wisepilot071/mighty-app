import { and, asc, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { fetchTranscript, transcriptText, type Cue } from "./transcript";
import { generateNotes, type ClassInfo, type Feedback } from "./generate";
import { GOOD_ENOUGH, PUBLISH_MIN, scoreNotes } from "./quality";
import type { NotesDoc, QualityReport } from "./types";

const minutes = (n: number) => n * 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

/**
 * Writes notes, scores them, and if they fall short writes them again with the reviewer's complaints in hand.
 * Keeps the best attempt. `budgetMs` stops new attempts when the time is nearly up.
 */
export async function writeBestNotes(info: ClassInfo, cues: Cue[], opts: { maxAttempts?: number; budgetMs?: number; log?: (m: string) => void } = {}) {
  const transcript = transcriptText(cues);
  const started = Date.now();
  const max = opts.maxAttempts ?? 3;
  let best: { notes: NotesDoc; quality: QualityReport } | null = null;
  let feedback: Feedback | undefined;
  let lastTook = 0;
  for (let attempt = 1; attempt <= max; attempt++) {
    if (best && opts.budgetMs && Date.now() - started + lastTook * 1.2 > opts.budgetMs) break;
    const t0 = Date.now();
    const notes = await generateNotes(info, transcript, feedback);
    const quality = await scoreNotes(notes, cues, transcript, info.courseTitle, attempt, info.deck);
    lastTook = Date.now() - t0;
    opts.log?.(`attempt ${attempt}: ${quality.score} (${quality.grade}) in ${Math.round(lastTook / 1000)}s`);
    if (!best || quality.score > best.quality.score) best = { notes, quality: { ...quality, attempts: attempt } };
    if (quality.score >= GOOD_ENOUGH) break;
    feedback = {
      unsupported: quality.judge?.unsupported ?? [],
      missing: quality.judge?.missing ?? [],
      comment: quality.judge?.comment || (quality.checks.structure.failed.length ? `Fix: ${quality.checks.structure.failed.join("; ")}` : ""),
    };
  }
  if (!best) throw new Error("No notes were produced");
  best.quality.attempts = Math.max(best.quality.attempts, 1);
  return best;
}

type Row = typeof schema.classNotes.$inferSelect;

/** Takes one queued class, and either finishes it or puts it back with a reason and a later retry time. */
export async function processNote(id: string, budgetMs = 240_000): Promise<Row["status"] | "SKIPPED"> {
  const now = Date.now();
  const [row] = await db
    .update(schema.classNotes)
    .set({ status: "WORKING", workingSince: iso(now), attempts: sql`${schema.classNotes.attempts} + 1`, updatedAt: iso(now) })
    .where(
      and(
        eq(schema.classNotes.id, id),
        or(
          and(inArray(schema.classNotes.status, ["PENDING", "WAITING"]), or(isNull(schema.classNotes.nextAttemptAt), lt(schema.classNotes.nextAttemptAt, iso(now)))),
          and(eq(schema.classNotes.status, "WORKING"), lt(schema.classNotes.workingSince, iso(now - minutes(15))))
        )
      )
    )
    .returning();
  if (!row) return "SKIPPED"; // someone else has it, or it is not due yet

  const put = (v: Partial<Row>) => db.update(schema.classNotes).set({ ...v, workingSince: null, updatedAt: new Date().toISOString() }).where(eq(schema.classNotes.id, id));
  const retryLater = async (status: "WAITING" | "PENDING", message: string, delayMin: number, giveUpAfter: number) => {
    if (row.attempts >= giveUpAfter) {
      await put({ status: "FAILED", lastError: message });
      return "FAILED" as const;
    }
    await put({ status, lastError: message, nextAttemptAt: iso(Date.now() + minutes(delayMin)) });
    return status;
  };

  try {
    const t = await fetchTranscript(row.youtubeUrl);
    if (!t.ok) {
      if (t.reason === "unavailable") {
        await put({ status: "FAILED", lastError: t.message });
        return "FAILED";
      }
      if (t.reason === "live" || t.reason === "no-captions") return retryLater("WAITING", t.message, row.attempts < 6 ? 45 : 360, 24);
      return retryLater("WAITING", t.message, 120, 10); // blocked or error
    }
    const chars = t.cues.reduce((n, c) => n + c.text.length + 1, 0);
    if (chars < 1500) return retryLater("WAITING", "The captions are still very short. Waiting for the full recording.", 60, 12);

    const info: ClassInfo = { courseTitle: row.courseTitle, instructor: row.instructor, sessionTitle: row.sessionTitle, sessionDate: row.sessionDate, durationMin: Math.round(t.durationSec / 60), deck: row.deckText };
    const { notes, quality } = await writeBestNotes(info, t.cues, { budgetMs });
    const publish = quality.score >= PUBLISH_MIN;
    await put({
      status: publish ? "READY" : "REVIEW",
      notes,
      quality,
      qualityScore: quality.score,
      qualityGrade: quality.grade,
      transcriptChars: chars,
      durationMin: info.durationMin,
      generatedAt: new Date().toISOString(),
      lastError: publish ? null : `Quality ${quality.score} is below the bar of ${PUBLISH_MIN}`,
      nextAttemptAt: null,
    });
    return publish ? "READY" : "REVIEW";
  } catch (e) {
    const msg = String((e as Error).message ?? e);
    // out of daily allowance is nobody's fault: wait, and do not count it as a failed attempt
    if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
      await put({ status: "PENDING", lastError: "The note writer is out of its daily allowance. Trying again later.", nextAttemptAt: iso(Date.now() + minutes(180)), attempts: Math.max(0, row.attempts - 1) });
      return "PENDING";
    }
    return retryLater("PENDING", msg.slice(0, 200), 30, 6);
  }
}

/**
 * Writes a finished class's notes again (for instance after a deck was attached) and swaps them in only when the
 * new set scores at least as well, so students never lose good notes to a worse attempt.
 */
export async function regenerateNote(id: string, log?: (m: string) => void) {
  const [row] = await db.select().from(schema.classNotes).where(eq(schema.classNotes.id, id)).limit(1);
  if (!row) throw new Error("No such class");
  const t = await fetchTranscript(row.youtubeUrl);
  if (!t.ok) throw new Error(t.message);
  const info: ClassInfo = { courseTitle: row.courseTitle, instructor: row.instructor, sessionTitle: row.sessionTitle, sessionDate: row.sessionDate, durationMin: Math.round(t.durationSec / 60), deck: row.deckText };
  const { notes, quality } = await writeBestNotes(info, t.cues, { budgetMs: 600_000, log });
  if (row.qualityScore !== null && quality.score < row.qualityScore) return { replaced: false, before: row.qualityScore, after: quality.score };
  await db
    .update(schema.classNotes)
    .set({ status: quality.score >= PUBLISH_MIN ? "READY" : "REVIEW", notes, quality, qualityScore: quality.score, qualityGrade: quality.grade, generatedAt: new Date().toISOString(), durationMin: info.durationMin, lastError: null, updatedAt: new Date().toISOString() })
    .where(eq(schema.classNotes.id, id));
  return { replaced: true, before: row.qualityScore, after: quality.score };
}

/** Works through queued classes, newest first, until the limit or the time budget is reached. */
export async function processPending(opts: { limit: number; budgetMs: number; courseIds?: string[]; concurrency?: number }) {
  const t0 = Date.now();
  const now = iso(Date.now());
  const due = and(
    or(
      and(inArray(schema.classNotes.status, ["PENDING", "WAITING"]), or(isNull(schema.classNotes.nextAttemptAt), lt(schema.classNotes.nextAttemptAt, now))),
      and(eq(schema.classNotes.status, "WORKING"), lt(schema.classNotes.workingSince, iso(Date.now() - minutes(15))))
    ),
    opts.courseIds ? inArray(schema.classNotes.courseId, opts.courseIds) : undefined
  );
  const rows = await db.select({ id: schema.classNotes.id }).from(schema.classNotes).where(due).orderBy(desc(schema.classNotes.sessionDate), asc(schema.classNotes.createdAt)).limit(opts.limit * 3);
  const results: Record<string, number> = {};
  let done = 0;
  let started = 0;
  const queue = [...rows];
  // a few classes at a time: each one is mostly waiting on the writer, so they overlap well
  const worker = async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      const left = opts.budgetMs - (Date.now() - t0);
      if (started >= opts.limit || left < 90_000) return;
      started++;
      const s = await processNote(r.id, left - 20_000);
      if (s === "SKIPPED") {
        started--;
        continue;
      }
      done++;
      results[s] = (results[s] ?? 0) + 1;
    }
  };
  await Promise.all(Array.from({ length: Math.min(opts.concurrency ?? 3, opts.limit) }, worker));
  return { processed: done, results };
}
