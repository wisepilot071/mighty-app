/**
 * Reads a slide deck (PDF) on this computer and sends its text to the live app for one class.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/notes-deck-push.ts --course "Economics" --session "Session 1" "C:/path/to/deck.pdf"
 *
 * Needs STUDYNEST_URL and NOTES_HELPER_SECRET (and GEMINI_API_KEY to read the PDF). The class's notes are then
 * written, or written again, using the deck.
 */
import fs from "fs";
import path from "path";
import { extractDeckText } from "../lib/notes/deck";

function arg(name: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : "";
}

async function main() {
  const course = arg("course");
  const session = arg("session");
  const file = process.argv[process.argv.length - 1];
  const base = (process.env.STUDYNEST_URL ?? "").replace(/\/$/, "");
  const secret = process.env.NOTES_HELPER_SECRET ?? "";
  if (!course || !session || !file.toLowerCase().endsWith(".pdf")) throw new Error('usage: notes-deck-push.ts --course "Economics" --session "Session 1" <deck.pdf>');
  if (!base || !secret) throw new Error("Set STUDYNEST_URL and NOTES_HELPER_SECRET first.");
  console.log(`reading ${path.basename(file)}...`);
  const deckText = await extractDeckText(fs.readFileSync(file));
  const res = await fetch(`${base}/api/cron/decks`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json", ...(process.env.VERCEL_BYPASS ? { "x-vercel-protection-bypass": process.env.VERCEL_BYPASS } : {}) },
    body: JSON.stringify({ course, session, deckName: path.basename(file), deckText }),
  });
  const body = await res.json().catch(() => ({}));
  console.log(res.ok ? `attached ${deckText.length} characters of slides to ${(body as { class: string }).class}` : `FAILED ${res.status}: ${JSON.stringify(body)}`);
  if (!res.ok) process.exit(1);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
