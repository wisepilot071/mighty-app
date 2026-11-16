import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { authed, HttpError } from "@/lib/http";
import { toMinutes } from "@/lib/time";
import { hhmm, parseBody, text } from "@/lib/validate";

const Patch = z
  .object({
    earliestStudyStart: hhmm,
    dailyEndTime: hhmm,
    protectedBreaks: z.array(z.object({ label: text(40), start: hhmm, end: hhmm })).max(6),
    bufferPercent: z.number().int().min(0).max(50),
    minBlockMinutes: z.number().int().min(5).max(120),
    maxBlockMinutes: z.number().int().min(15).max(240),
    maxDailySubjects: z.number().int().min(1).max(10),
    weeklyTargetMinutes: z.number().int().min(60).max(3000),
    energyToday: z.number().int().min(1).max(5).nullable(),
    showInDirectory: z.boolean(),
  })
  .partial();

/** What the client may see about the account. Never the token. */
const publicUser = (u: typeof schema.users.$inferSelect) => ({
  name: u.name,
  slug: u.slug,
  avatar: u.avatar,
  program: u.program,
  batch: u.batch,
  currentTerm: u.currentTerm,
  lastSyncAt: u.lastSyncAt,
  earliestStudyStart: u.earliestStudyStart,
  dailyEndTime: u.dailyEndTime,
  protectedBreaks: u.protectedBreaks,
  bufferPercent: u.bufferPercent,
  minBlockMinutes: u.minBlockMinutes,
  maxBlockMinutes: u.maxBlockMinutes,
  maxDailySubjects: u.maxDailySubjects,
  weeklyTargetMinutes: u.weeklyTargetMinutes,
  showInDirectory: u.showInDirectory,
});

export const GET = authed(async (_req, user) => Response.json({ user: publicUser(user) }));

export const PATCH = authed(async (req, user) => {
  const patch = await parseBody(req, Patch);
  const start = patch.earliestStudyStart ?? user.earliestStudyStart;
  const end = patch.dailyEndTime ?? user.dailyEndTime;
  if ((patch.earliestStudyStart || patch.dailyEndTime) && toMinutes(end) - toMinutes(start) < 60)
    throw new HttpError(400, "Your study hours need to end at least an hour after they start.");
  const [updated] = await db.update(schema.users).set({ ...patch, updatedAt: new Date().toISOString() }).where(eq(schema.users.id, user.id)).returning();
  return Response.json({ user: publicUser(updated) });
});
