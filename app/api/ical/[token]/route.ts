import { dbReady } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { HttpError, rateLimit } from "@/lib/http";
import { buildFeed, userForFeedToken } from "@/lib/calendar-feed";

/**
 * The student's private calendar link, read by Google Calendar or a phone's calendar app. There is no cookie here:
 * the secret in the link is the only key, and it only ever opens that one student's own schedule.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    await dbReady();
    const token = (await ctx.params).token.replace(/\.ics$/i, "");
    await rateLimit(`ical:${sha256(token).slice(0, 16)}`, 120, 3600);
    const user = await userForFeedToken(token);
    if (!user) return new Response("Not found", { status: 404 });
    return new Response(await buildFeed(user), {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="studynest.ics"',
        "Cache-Control": "private, max-age=900",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (err) {
    if (err instanceof HttpError) return new Response(err.message, { status: err.status });
    console.error("ical error:", err instanceof Error ? err.message : "unknown");
    return new Response("Something went wrong", { status: 500 });
  }
}
