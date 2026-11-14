import { after } from "next/server";
import { authed, rateLimit } from "@/lib/http";
import { discoverForUser } from "@/lib/notes/discover";
import { processPending } from "@/lib/notes/pipeline";
import { myCourseIds } from "@/lib/notes/access";

export const maxDuration = 300;

/**
 * Called when a student opens Notes: looks for new class recordings in their own Nexus courses, queues them, and
 * (after replying) writes notes for whatever is waiting in those courses.
 */
export const POST = authed(async (_req, user) => {
  await rateLimit(`notes-refresh:${user.id}`, 6, 600);
  const found = await discoverForUser(user.id);
  const courseIds = await myCourseIds(user);
  after(async () => {
    try {
      await processPending({ limit: 3, budgetMs: 270_000, courseIds, concurrency: 3 });
    } catch (e) {
      console.error("notes: background run failed:", e instanceof Error ? e.message : "unknown");
    }
  });
  return Response.json({ recordings: found.recordings, queued: found.queued });
});
