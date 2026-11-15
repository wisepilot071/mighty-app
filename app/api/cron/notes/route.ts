import { jobAuthorised } from "@/lib/notes/secret";
import { discoverAll } from "@/lib/notes/discover";
import { processPending } from "@/lib/notes/pipeline";

export const maxDuration = 300;

const authorised = jobAuthorised;

/** The daily job: look for new class recordings everywhere, then write notes for as many as the time allows. */
export async function GET(req: Request) {
  if (!authorised(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  // ?discover=0 skips the look for new recordings, for a run that only works through what is waiting
  const skip = new URL(req.url).searchParams.get("discover") === "0";
  const t0 = Date.now();
  const found = skip ? null : await discoverAll(50_000);
  const written = await processPending({ limit: 6, budgetMs: 280_000 - (Date.now() - t0), concurrency: 3 });
  return Response.json({ found, written });
}
