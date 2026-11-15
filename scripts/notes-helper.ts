/**
 * The caption helper. YouTube will not give captions to cloud servers, but it will to an ordinary home or office
 * connection, so this runs on any such computer: it asks the app which classes still have no transcript, fetches
 * their captions from YouTube and sends them to the app, which then writes the notes.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/notes-helper.ts [--write]
 *
 * Needs in the environment: STUDYNEST_URL (e.g. https://studynest-mesa.vercel.app) and NOTES_HELPER_SECRET (the same
 * value the app has). VERCEL_BYPASS is only needed while the site is behind Vercel's deployment protection.
 * --write also asks the app to start writing notes straight away, a few classes at a time.
 * The app can also listen to recordings by itself, so this helper is a faster, cheaper path, not a requirement.
 */
import { fetchTranscript } from "../lib/notes/transcript";

const BASE = (process.env.STUDYNEST_URL ?? "").replace(/\/$/, "");
const SECRET = process.env.NOTES_HELPER_SECRET ?? process.env.CRON_SECRET ?? "";
const headers: Record<string, string> = { Authorization: `Bearer ${SECRET}`, ...(process.env.VERCEL_BYPASS ? { "x-vercel-protection-bypass": process.env.VERCEL_BYPASS } : {}) };

async function main() {
  if (!BASE || !SECRET) throw new Error("Set STUDYNEST_URL and NOTES_HELPER_SECRET first.");
  const res = await fetch(`${BASE}/api/cron/transcripts`, { headers });
  if (!res.ok) throw new Error(`The app answered ${res.status} when asked for the list.`);
  const { classes } = (await res.json()) as { classes: { id: string; youtubeUrl: string; course: string; session: string; status: string }[] };
  console.log(`${classes.length} class(es) without a transcript`);
  let sent = 0;
  for (const c of classes) {
    const t = await fetchTranscript(c.youtubeUrl);
    if (!t.ok) {
      console.log(`  skip  ${c.course} / ${c.session}: ${t.message}`);
      continue;
    }
    const up = await fetch(`${BASE}/api/cron/transcripts`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ id: c.id, durationSec: Math.round(t.durationSec), cues: t.cues }) });
    const ok = up.ok && ((await up.json()) as { saved: number }).saved === 1;
    console.log(`  ${ok ? "sent " : "FAIL "} ${c.course} / ${c.session} (${t.cues.length} lines, ${Math.round(t.durationSec / 60)} min)`);
    if (ok) sent++;
  }
  console.log(`sent ${sent} transcript(s)`);

  if (process.argv.includes("--write")) {
    let quiet = 0;
    for (let round = 1; round <= 14 && quiet < 3; round++) {
      // the first round also looks for new recordings and the course resources; later rounds only write
      try {
        const r = await fetch(`${BASE}/api/cron/notes${round === 1 ? "" : "?discover=0"}`, { headers, signal: AbortSignal.timeout(330_000) });
        const body = (await r.json().catch(() => ({}))) as { written?: { processed: number; results: Record<string, number> } };
        console.log(`  round ${round}: ${r.status} ${JSON.stringify(body.written ?? body)}`);
        quiet = body.written?.results?.READY ? 0 : quiet + 1;
      } catch {
        // the app keeps working after the connection gives up; wait and carry on
        console.log(`  round ${round}: still working on the server`);
        await new Promise((res) => setTimeout(res, 60_000));
      }
    }
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
