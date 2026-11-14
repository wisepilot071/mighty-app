import { timingSafeEqual } from "crypto";
import { discoverAll } from "@/lib/notes/discover";
import { processPending } from "@/lib/notes/pipeline";

export const maxDuration = 300;

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

/** The daily job: look for new class recordings everywhere, then write notes for as many as the time allows. */
export async function GET(req: Request) {
  if (!authorised(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  const found = await discoverAll(60_000);
  const written = await processPending({ limit: 9, budgetMs: 270_000, concurrency: 3 });
  return Response.json({ found, written });
}
