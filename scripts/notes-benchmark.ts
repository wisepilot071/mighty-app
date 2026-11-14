/**
 * Benchmarks the notes writer on a real class recording.
 *
 *   npx tsx scripts/notes-benchmark.ts <youtube-url> --course "Economics Mastery with Ronak" --title "Session 1" \
 *        --date 2026-11-05 [--gold benchmarks/gold/economics-session-1.md] [--out benchmarks/results/economics-1.json]
 *
 * It fetches the captions, writes the notes (up to three attempts, each scored by the quality rubric in
 * lib/notes/quality.ts) and, when a hand-written reference is given, measures how much of the reference the
 * generated notes cover: every point of the reference is marked covered, partly covered or missing, and every
 * figure in the reference is looked for in the generated notes.
 */
import fs from "fs";
import path from "path";
import { fetchTranscript } from "../lib/notes/transcript";
import { writeBestNotes } from "../lib/notes/pipeline";
import { notesToMarkdown } from "../lib/notes/generate";
import { askJson, Type } from "../lib/notes/ai";
import { notePdf } from "../lib/notes/pdf";
import { extractDeckText } from "../lib/notes/deck";

function arg(name: string, def = ""): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
}

const figures = (s: string) => {
  const out = new Set<string>();
  for (const m of s.replace(/(\d),(\d)/g, "$1$2").matchAll(/\d+(?:\.\d+)?/g)) if (parseFloat(m[0]) >= 10 || m[0].includes(".")) out.add(m[0]);
  return out;
};

async function compareToGold(ours: string, gold: string) {
  const points = gold.split("\n").filter((l) => /^\s*-\s+/.test(l)).map((l) => l.replace(/^\s*-\s+/, "").trim());
  const r = await askJson<{ marks: { n: number; status: "covered" | "partial" | "missing" }[]; extra: string[] }>({
    temperature: 0,
    schema: {
      type: Type.OBJECT,
      properties: {
        marks: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { n: { type: Type.INTEGER }, status: { type: Type.STRING, enum: ["covered", "partial", "missing"] } }, required: ["n", "status"] } },
        extra: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ["marks", "extra"],
    },
    prompt: `Below are REFERENCE points (a careful human's notes of one class) and a set of CANDIDATE notes of the same class. For each numbered reference point, say whether the candidate covers it: "covered" (the same idea, with the key detail), "partial" (the topic is there but a key detail is missing or vague) or "missing". Judge meaning, not wording. Then list up to 5 important things the candidate has that the reference lacks ("extra"), or an empty list.

REFERENCE POINTS:
${points.map((p, i) => `${i + 1}. ${p}`).join("\n")}

CANDIDATE NOTES:
${ours}`,
  });
  const by = new Map(r.marks.map((m) => [m.n, m.status]));
  const status = points.map((_, i) => by.get(i + 1) ?? "missing");
  const covered = status.filter((s) => s === "covered").length;
  const partial = status.filter((s) => s === "partial").length;
  const recall = (covered + partial * 0.5) / points.length;
  const gf = figures(gold);
  const of = figures(ours.replace(/(\d),(\d)/g, "$1$2"));
  const figHit = [...gf].filter((f) => of.has(f));
  return {
    points: points.length,
    covered,
    partial,
    missing: points.length - covered - partial,
    recall: Math.round(recall * 100),
    missed: points.filter((_, i) => status[i] === "missing"),
    figures: { found: figHit.length, total: gf.size, missing: [...gf].filter((f) => !of.has(f)) },
    extra: r.extra,
  };
}

async function main() {
  const url = process.argv[2];
  if (!url || url.startsWith("--")) throw new Error("usage: notes-benchmark.ts <youtube-url> --course ... --title ... [--date ...] [--deck slides.pdf] [--gold file] [--out file]");
  const info = { courseTitle: arg("course", "Class"), instructor: arg("instructor") || null, sessionTitle: arg("title", "Session"), sessionDate: arg("date") || null, durationMin: null as number | null, deck: null as string | null };

  const deckFile = arg("deck");
  let deck: string | null = null;
  if (deckFile) {
    console.log("reading the deck...");
    deck = await extractDeckText(fs.readFileSync(deckFile));
    console.log(`  ${deck.length} characters from the slides`);
  }

  console.log("fetching captions...");
  const t = await fetchTranscript(url);
  if (!t.ok) throw new Error(`no transcript: ${t.reason} - ${t.message}`);
  info.durationMin = Math.round(t.durationSec / 60);
  info.deck = deck;
  console.log(`  ${t.cues.length} cues, ${info.durationMin} min, ${t.language}${t.auto ? " (auto captions)" : ""}`);

  const t0 = Date.now();
  const { notes, quality } = await writeBestNotes(info, t.cues, { log: (m) => console.log("  " + m) });
  const md = notesToMarkdown(notes);
  console.log(`\nwritten in ${Math.round((Date.now() - t0) / 1000)}s  |  ${notes.sections.length} sections, ${notes.sections.reduce((n, s) => n + s.points.length, 0)} points, ${notes.keyTerms.length} key terms`);
  console.log(`\nQUALITY ${quality.score}/100 (${quality.grade})  after ${quality.attempts} attempt(s)`);
  console.log("  parts:", JSON.stringify(quality.parts));
  console.log(`  figures ${quality.checks.numbers.found}/${quality.checks.numbers.total} (recurring ${quality.checks.figureRecall.found}/${quality.checks.figureRecall.total}), names ${quality.checks.names.found}/${quality.checks.names.total}, stretches ${quality.checks.coverage.covered}/${quality.checks.coverage.total}, words ${(quality.checks.wordRatio * 100).toFixed(1)}% of transcript`);
  if (quality.checks.structure.failed.length) console.log("  shape checks failed:", quality.checks.structure.failed.join("; "));
  if (quality.judge) console.log(`  reviewer: faithful ${quality.judge.faithfulness}/5, topics covered ${quality.judge.topicRecall}%, clarity ${quality.judge.clarity}/5, useful ${quality.judge.usefulness}/5 - ${quality.judge.comment}`);

  let gold: Awaited<ReturnType<typeof compareToGold>> | null = null;
  const goldFile = arg("gold");
  if (goldFile) {
    gold = await compareToGold(md, fs.readFileSync(goldFile, "utf8"));
    console.log(`\nVS HAND-WRITTEN REFERENCE: ${gold.recall}% of its points covered (${gold.covered} full, ${gold.partial} partial, ${gold.missing} missing of ${gold.points}); figures ${gold.figures.found}/${gold.figures.total}`);
    if (gold.missed.length) console.log("  missed:\n   - " + gold.missed.join("\n   - "));
    if (gold.extra.length) console.log("  extra in ours:\n   - " + gold.extra.join("\n   - "));
  }

  const out = arg("out");
  if (out) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), url, info, quality, gold, notes }, null, 2));
    fs.writeFileSync(out.replace(/\.json$/, ".md"), md);
    const pdf = await notePdf({ ...info, youtubeUrl: url, notes, qualityScore: quality.score, qualityGrade: quality.grade, quality, durationMin: info.durationMin });
    fs.writeFileSync(out.replace(/\.json$/, ".pdf"), pdf);
    console.log("\nsaved", out, "(+ .md, .pdf)");
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
