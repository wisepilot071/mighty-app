import { timingSafeEqual } from "crypto";

/**
 * Who may call the notes job endpoints: Vercel's scheduler (which sends CRON_SECRET) and the caption helper
 * (which sends NOTES_HELPER_SECRET). Either secret must be set on the server to be accepted.
 */
export function jobAuthorised(req: Request): boolean {
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  for (const secret of [process.env.CRON_SECRET, process.env.NOTES_HELPER_SECRET]) {
    if (!secret || secret.length < 16) continue;
    const want = Buffer.from(`Bearer ${secret}`);
    if (given.length === want.length && timingSafeEqual(given, want)) return true;
  }
  return false;
}
