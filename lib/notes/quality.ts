/**
 * The quality benchmark for class notes.
 *
 * Every set of notes is scored out of 100 before a student sees it. The score mixes two kinds of evidence so that
 * neither can be fooled on its own:
 *
 *   1. Checks that need no AI, run on the transcript and the notes themselves:
 *        - Figures: every number in the notes was actually spoken in the class.
 *        - Names: every proper name in the notes appears in the class (allowing for caption spelling mistakes).
 *        - Coverage: the class is cut into ten equal stretches; each stretch's most distinctive words must show up
 *          in the notes, so the second half of a class cannot be skipped. The figures the class kept returning to
 *          (valuations, percentages, prices) must also be in the notes.
 *        - Shape: the right number of sections, points per section, key terms, questions, and a sensible length.
 *   2. A separate AI reviewer that reads the whole transcript and the notes. It first lists the class's own topics,
 *      cases and activities, then marks each as covered, partly covered or missing (that list is the coverage
 *      score), marks faithfulness, clarity and usefulness from 1 to 5, and lists any claim it cannot find in the class.
 *
 *   faithfulness 30%  (half figures+names, half reviewer)
 *   coverage     25%  (35% stretches, 15% recurring figures, 50% the reviewer's topic list)
 *   structure    15%  (shape checks)
 *   clarity      15%  (reviewer)
 *   usefulness   15%  (reviewer)
 *
 * Grades: Excellent 85+, Good 75+, Fair 60+, Needs review below 60. A reviewer faithfulness of 2 or less caps the
 * score at 59, and covering under 55% of the class's topics caps it at 69, whatever else is true. Notes below 60 are never shown to students.
 */
import { askJson, Type } from "./ai";
import { notesToMarkdown } from "./generate";
import type { Cue } from "./transcript";
import type { NotesDoc, QualityGrade, QualityReport } from "./types";

export const RUBRIC_VERSION = 2;
export const PUBLISH_MIN = 60;
export const GOOD_ENOUGH = 80;

const STOP = new Set(
  `about above after again against all also although always among and any are because been before being below between both but can could did does doing down during each either else even ever every few for from further had has have having her here hers him his how however into its itself just least less like made make many may might more most much must myself neither never nor not now off often once only other our ours out over own per quite rather really same shall she should since some such than that the their theirs them then there these they this those though through thus too under until upon use used using very was way well were what when where whether which while who whom whose why will with within without would yet you your yours yeah okay right know think going gonna want need let say said says see look come take thing things kind sort bit lot one two three four five first second third next last back good great actually basically literally essentially probably maybe something someone anything everyone everything because guys class today guess call called talk talking mean means`.split(/\s+/)
);

const words = (s: string) => s.toLowerCase().match(/[a-z][a-z'-]*/g) ?? [];
const stem = (w: string) => w.replace(/(?:ing|ed|es|s|ly)$/, "").replace(/(.)\1$/, "$1");

function notesText(n: NotesDoc, withHeadings = true): string {
  return [n.title, n.recap, ...n.sections.flatMap((s) => [...(withHeadings ? [s.heading] : []), ...s.points]), ...n.keyTerms.flatMap((k) => [k.term, k.meaning]), ...n.nextSteps, ...n.revisionQuestions].join("\n");
}

// ── figures ────────────────────────────────────────────────────────────────

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function spoken(n: number): string[] {
  if (n < 20) return [ONES[n]];
  if (n < 100) return [n % 10 ? `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}` : TENS[Math.floor(n / 10)], n % 10 ? `${TENS[Math.floor(n / 10)]}-${ONES[n % 10]}` : ""];
  if (n === 100) return ["hundred", "one hundred", "a hundred"];
  if (n === 1000) return ["thousand", "one thousand", "a thousand"];
  return [];
}

export function checkNumbers(notes: NotesDoc, transcript: string): { found: number; total: number } {
  const t = transcript.toLowerCase().replace(/(\d),(\d)/g, "$1$2").replace(/(\d)\s*(?:percent|per cent)/g, "$1%");
  const text = notesText(notes).replace(/(\d),(\d)/g, "$1$2");
  const nums = new Set<string>();
  for (const m of text.matchAll(/\b\d+(?:\.\d+)?%?/g)) {
    const v = m[0];
    const plain = parseFloat(v);
    // single digits are usually "step 3" or "2 types"; only count figures that carry a claim
    if (plain < 10 && !v.endsWith("%") && !v.includes(".")) continue;
    nums.add(v);
  }
  let found = 0;
  for (const v of nums) {
    const digits = v.replace("%", "");
    const asNumber = parseFloat(digits);
    const hit =
      t.includes(v) ||
      new RegExp(`(^|[^\\d.])${digits.replace(".", "\\.")}([^\\d]|$)`).test(t) ||
      (Number.isInteger(asNumber) && spoken(asNumber).some((w) => w && t.includes(w)));
    if (hit) found++;
  }
  return { found, total: nums.size };
}

/** The figures the class kept returning to (said three or more times) that the notes also carry. */
export function checkFigureRecall(notes: NotesDoc, transcript: string): { found: number; total: number } {
  const counts = new Map<string, number>();
  for (const m of transcript.replace(/(\d),(\d)/g, "$1$2").matchAll(/\b\d+(?:\.\d+)?%?/g)) {
    const v = m[0].replace("%", "");
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const key = [...counts.entries()]
    .filter(([v, n]) => n >= 3 && (parseFloat(v) >= 10 || v.includes(".")))
    .filter(([v]) => !/^(19|20)\d\d$/.test(v))
    .map(([v]) => v);
  const mine = new Set(notesText(notes).replace(/(\d),(\d)/g, "$1$2").match(/\d+(?:\.\d+)?/g) ?? []);
  return { found: key.filter((v) => mine.has(v)).length, total: key.length };
}

// ── names ──────────────────────────────────────────────────────────────────

function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    let rowMin = prev[0];
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
      rowMin = Math.min(rowMin, prev[j]);
    }
    if (rowMin > max) return false;
  }
  return prev[b.length] <= max;
}

export function checkNames(notes: NotesDoc, transcript: string): { found: number; total: number } {
  const vocab = new Set(words(transcript));
  const byLen = new Map<number, string[]>();
  for (const w of vocab) byLen.set(w.length, [...(byLen.get(w.length) ?? []), w]);
  const names = new Set<string>();
  const lines = [notes.recap, ...notes.sections.flatMap((s) => s.points), ...notes.keyTerms.map((k) => k.meaning), ...notes.nextSteps];
  for (const line of lines) {
    const toks = line.match(/[A-Za-z][A-Za-z'-]*/g) ?? [];
    toks.forEach((tok, i) => {
      if (i === 0) return; // sentence starts are capitalised anyway
      const isName = (/^[A-Z][a-z]{3,}/.test(tok) || /^[A-Z]{3,}$/.test(tok)) && !STOP.has(tok.toLowerCase());
      if (isName) names.add(tok.toLowerCase());
    });
  }
  let found = 0;
  for (const n of names) {
    if (vocab.has(n) || vocab.has(n.replace(/s$/, "")) || vocab.has(n + "s")) {
      found++;
      continue;
    }
    const max = n.length <= 5 ? 1 : n.length <= 9 ? 2 : 3;
    let ok = false;
    for (let L = n.length - max; L <= n.length + max && !ok; L++) for (const w of byLen.get(L) ?? []) if (within(n, w, max)) { ok = true; break; }
    if (ok) found++;
  }
  return { found, total: names.size };
}

// ── coverage ───────────────────────────────────────────────────────────────

export function checkCoverage(notes: NotesDoc, cues: Cue[], chunks = 10): { covered: number; total: number } {
  if (cues.length < chunks * 5) return { covered: chunks, total: chunks };
  const per = Math.ceil(cues.length / chunks);
  const tf: Map<string, number>[] = [];
  for (let c = 0; c < chunks; c++) {
    const m = new Map<string, number>();
    for (const cue of cues.slice(c * per, (c + 1) * per)) for (const w of words(cue.text)) if (w.length >= 4 && !STOP.has(w)) m.set(stem(w), (m.get(stem(w)) ?? 0) + 1);
    tf.push(m);
  }
  const df = new Map<string, number>();
  for (const m of tf) for (const w of m.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  const mine = new Set(words(notesText(notes)).map(stem));
  let covered = 0;
  for (const m of tf) {
    const top = [...m.entries()]
      .filter(([, n]) => n >= 3)
      .map(([w, n]) => [w, n * Math.log(1 + chunks / (df.get(w) ?? 1))] as const)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([w]) => w);
    if (!top.length) {
      covered++;
      continue;
    }
    if (top.filter((w) => mine.has(w)).length >= 2) covered++;
  }
  return { covered, total: chunks };
}

// ── shape ──────────────────────────────────────────────────────────────────

export function checkStructure(notes: NotesDoc, transcriptWords: number): { passed: number; total: number; failed: string[]; wordRatio: number } {
  const failed: string[] = [];
  const noteWords = words(notesText(notes)).length;
  const wordRatio = transcriptWords ? noteWords / transcriptWords : 0;
  const pointWords = notes.sections.flatMap((s) => s.points).map((p) => words(p).length);
  const avgPoint = pointWords.length ? pointWords.reduce((a, b) => a + b, 0) / pointWords.length : 0;
  const heads = notes.sections.map((s) => s.heading.toLowerCase());
  const longClass = transcriptWords > 6000;
  const checks: [string, boolean][] = [
    [longClass ? "6-12 sections" : "3-12 sections", notes.sections.length >= (longClass ? 6 : 3) && notes.sections.length <= 12],
    ["3 or more points in most sections", notes.sections.filter((s) => s.points.length >= 3).length >= Math.ceil(notes.sections.length * 0.7)],
    ["points are full sentences (8-45 words)", avgPoint >= 8 && avgPoint <= 45],
    ["recap of 25-110 words", (() => { const n = words(notes.recap).length; return n >= 25 && n <= 110; })()],
    ["5 or more key terms", notes.keyTerms.length >= 5],
    ["3 or more revision questions", notes.revisionQuestions.length >= 3],
    ["no repeated headings", new Set(heads).size === heads.length],
    ["notes are 3-15% of the transcript length", wordRatio >= 0.03 && wordRatio <= 0.15],
  ];
  for (const [name, ok] of checks) if (!ok) failed.push(name);
  return { passed: checks.length - failed.length, total: checks.length, failed, wordRatio: Math.round(wordRatio * 1000) / 1000 };
}

// ── the reviewer ───────────────────────────────────────────────────────────

const N = Type.INTEGER;
const JUDGE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    topics: {
      type: Type.ARRAY,
      items: { type: Type.OBJECT, properties: { topic: { type: Type.STRING }, status: { type: Type.STRING, enum: ["covered", "partial", "missing"] } }, required: ["topic", "status"] },
    },
    faithfulness: { type: N },
    clarity: { type: N },
    usefulness: { type: N },
    unsupported: { type: Type.ARRAY, items: { type: Type.STRING } },
    missing: { type: Type.ARRAY, items: { type: Type.STRING } },
    comment: { type: Type.STRING },
  },
  required: ["topics", "faithfulness", "clarity", "usefulness", "unsupported", "missing", "comment"],
};

export async function judgeNotes(notes: NotesDoc, transcript: string, course: string, deck?: string | null) {
  const prompt = `You are a strict reviewer of study notes. The notes were written from the transcript of one recorded class in "${course}". Mark them against the transcript only.

The transcript is auto-generated speech-to-text, so it has mis-heard words ("parto" for "Pareto"). Notes that correct an obvious mis-hearing are RIGHT, not unsupported.${deck ? " You are also given the instructor's slide deck: spellings, definitions and figures that appear on the slides are supported, and the deck's structure is a fair guide to what the class set out to teach. But the notes should not present slide content the class clearly never reached." : ""}

STEP 1 - "topics": read the whole transcript and list every distinct thing the class taught or did, in order: each concept, framework, definition, worked example, case, exercise, simulation or role-play (with what each team or person did and the numbers they used), and each piece of advice or assignment. Aim for 30 to 50 items for a class of about 100 minutes, each as fine-grained as one bullet in a very careful set of notes (one fact, rule, figure, example or piece of advice). Do include the instructor's framing of the course or session (its purpose, what it will and will not cover, what is expected of students, advice, what comes next) and the precise definitions of key words. Skip only greetings, breaks, tech problems and small talk. Mark each: "covered" (the notes carry the idea with its key detail, such as the figures or the outcome), "partial" (the topic is there but a named item, a figure or the outcome is missing or vague), or "missing". Judge meaning, not wording. Be demanding: a vague one-line mention of an exercise whose numbers and outcome are left out is "partial" at best.

STEP 2 - mark from 1 to 5 (5 = excellent, 3 = acceptable, 1 = poor):
- faithfulness: is every claim, figure, name and example in the notes actually in the class? 5 = nothing invented or distorted; 3 = one or two small slips; 1 = several things the class never said.
- clarity: is each point clear, specific and correct on its own, in plain language, with no filler or vague lines?
- usefulness: could a student who missed the class learn and revise from these notes alone, including definitions, frameworks, worked examples and what to do next?

Also list up to 5 "unsupported" items (quote the notes' words; claims you cannot find in the transcript) and up to 5 "missing" items (the most important things taught that the notes leave out). Use empty lists when there are none. "comment" is one sentence on the biggest weakness. Give 5 only when there is nothing to improve.

NOTES:
${notesToMarkdown(notes)}

${deck ? `SLIDE DECK:\n${deck.slice(0, 60_000)}\n\n` : ""}TRANSCRIPT:
${transcript}`;
  const r = await askJson<{ topics: { topic: string; status: "covered" | "partial" | "missing" }[]; faithfulness: number; clarity: number; usefulness: number; unsupported: string[]; missing: string[]; comment: string }>({ prompt, schema: JUDGE_SCHEMA, temperature: 0 });
  const mark = (n: number) => Math.min(5, Math.max(1, Math.round(Number(n) || 1)));
  const topics = (r.topics ?? []).filter((t) => t.topic && ["covered", "partial", "missing"].includes(t.status)).slice(0, 60);
  const topicRecall = topics.length ? Math.round(((topics.filter((t) => t.status === "covered").length + topics.filter((t) => t.status === "partial").length * 0.5) / topics.length) * 100) : 0;
  const gaps = topics.filter((t) => t.status !== "covered").map((t) => (t.status === "partial" ? `${t.topic} (only partly covered: add the missing detail)` : t.topic));
  return {
    faithfulness: mark(r.faithfulness),
    clarity: mark(r.clarity),
    usefulness: mark(r.usefulness),
    topics,
    topicRecall,
    unsupported: (r.unsupported ?? []).slice(0, 6).map(String),
    missing: [...new Set([...gaps, ...(r.missing ?? []).map(String)])].slice(0, 12),
    comment: String(r.comment ?? "").slice(0, 300),
  };
}

// ── the score ──────────────────────────────────────────────────────────────

export const gradeFor = (score: number): QualityGrade => (score >= 85 ? "Excellent" : score >= 75 ? "Good" : score >= 60 ? "Fair" : "Needs review");

const pct = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 100);
const ratio = (c: { found: number; total: number }) => (c.total === 0 ? 1 : c.found / c.total);

export function combine(checks: QualityReport["checks"], judge: QualityReport["judge"]): Pick<QualityReport, "score" | "grade" | "parts"> {
  const grounded = (ratio(checks.numbers) + ratio(checks.names)) / 2;
  const stretches = checks.coverage.total ? Math.min(1, checks.coverage.covered / checks.coverage.total / 0.9) : 1;
  const figures = checks.figureRecall.total >= 4 ? ratio(checks.figureRecall) : stretches; // too few recurring figures to judge by
  const shape = checks.structure.total ? checks.structure.passed / checks.structure.total : 1;
  const j = (k: "faithfulness" | "clarity" | "usefulness") => (judge ? (judge[k] - 1) / 4 : null);
  const mix = (a: number, b: number | null) => (b === null ? a : (a + b) / 2);
  const coverage = judge ? 0.35 * stretches + 0.15 * figures + 0.5 * (judge.topicRecall / 100) : 0.7 * stretches + 0.3 * figures;
  const parts = {
    faithfulness: pct(mix(grounded, j("faithfulness"))),
    coverage: pct(coverage),
    structure: pct(shape),
    clarity: pct(j("clarity") ?? shape),
    usefulness: pct(j("usefulness") ?? shape),
  };
  let score = Math.round(parts.faithfulness * 0.3 + parts.coverage * 0.25 + parts.structure * 0.15 + parts.clarity * 0.15 + parts.usefulness * 0.15);
  if (judge && judge.faithfulness <= 2) score = Math.min(score, 59);
  if (judge && judge.topicRecall < 55) score = Math.min(score, 69); // missing nearly half the class can never be better than Fair
  return { score, grade: gradeFor(score), parts };
}

export async function scoreNotes(notes: NotesDoc, cues: Cue[], transcript: string, course: string, attempts = 1, deck?: string | null): Promise<QualityReport> {
  const transcriptWords = words(cues.map((c) => c.text).join(" ")).length;
  const spoken = cues.map((c) => c.text).join(" ");
  // figures and names may come from the class or from the slides
  const plain = deck ? `${spoken}\n${deck}` : spoken;
  const s = checkStructure(notes, transcriptWords);
  const checks: QualityReport["checks"] = {
    numbers: checkNumbers(notes, plain),
    figureRecall: checkFigureRecall(notes, spoken),
    names: checkNames(notes, plain),
    coverage: checkCoverage(notes, cues),
    wordRatio: s.wordRatio,
    structure: { passed: s.passed, total: s.total, failed: s.failed },
  };
  let judge: QualityReport["judge"] = null;
  try {
    judge = await judgeNotes(notes, transcript, course, deck);
  } catch {
    judge = null; // the automatic checks still stand; the score is then less certain, so it is capped below
  }
  const c = combine(checks, judge);
  // without the reviewer a set of notes cannot reach Good
  const score = judge ? c.score : Math.min(c.score, 74);
  return { rubric: RUBRIC_VERSION, ...c, score, grade: gradeFor(score), checks, judge, attempts };
}
