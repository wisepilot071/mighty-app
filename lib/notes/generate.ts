import { askJson, Type } from "./ai";
import type { NotesDoc } from "./types";

const S = Type.STRING;
const SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: S },
    recap: { type: S },
    sections: {
      type: Type.ARRAY,
      items: { type: Type.OBJECT, properties: { heading: { type: S }, points: { type: Type.ARRAY, items: { type: S } } }, required: ["heading", "points"] },
    },
    keyTerms: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { term: { type: S }, meaning: { type: S } }, required: ["term", "meaning"] } },
    nextSteps: { type: Type.ARRAY, items: { type: S } },
    revisionQuestions: { type: Type.ARRAY, items: { type: S } },
  },
  required: ["title", "recap", "sections", "keyTerms", "nextSteps", "revisionQuestions"],
};

export interface ClassInfo {
  courseTitle: string;
  instructor: string | null;
  sessionTitle: string;
  sessionDate: string | null;
  durationMin: number | null;
  /** Text of the instructor's slides for this class, if available. */
  deck?: string | null;
  /** Text from the course's Resources section on Nexus (outline, text notes, file names). */
  resources?: string | null;
}

/** What the last attempt got wrong, passed back so the next attempt can fix it. */
export interface Feedback {
  unsupported: string[];
  missing: string[];
  comment: string;
}

export function writerPrompt(info: ClassInfo, transcript: string, feedback?: Feedback): string {
  const fixes = feedback
    ? [
        "",
        "YOUR LAST ATTEMPT WAS CHECKED AND NEEDS FIXING:",
        feedback.comment ? `- Reviewer: ${feedback.comment}` : "",
        feedback.unsupported.length ? `- These claims were not supported by the transcript, so remove or correct them:\n${feedback.unsupported.map((u) => `  * ${u}`).join("\n")}` : "",
        feedback.missing.length ? `- These important parts of the class were missing, so add them:\n${feedback.missing.map((m) => `  * ${m}`).join("\n")}` : "",
        "",
      ]
        .filter((l, i, a) => l !== "" || a[i - 1] !== "")
        .join("\n")
    : "";
  return `You write study notes for students of a business school from the transcript of one recorded class.

CLASS: ${info.courseTitle}${info.instructor ? ` (taught by ${info.instructor})` : ""} - ${info.sessionTitle}${info.sessionDate ? `, ${info.sessionDate}` : ""}${info.durationMin ? `, about ${info.durationMin} minutes long` : ""}.

You are given the transcript of the class and, when there is one, the instructor's own slide deck.

The transcript is auto-generated speech-to-text, so it has errors: mis-heard words and names ("parto optimality" is really "Pareto optimality"), almost no punctuation, and people talking over each other. Use the course and the surrounding sentences to work out what was really meant and write the correct term. Timestamps like [12:30] mark the minute of the class.

WRITE:
- "title": a short title for what this class taught (not the course name).
- "recap": 2-4 sentences. What the class covered and the main idea a student should leave with.
- "sections": the class in the order it was taught, 8-12 sections for a class of about 100 minutes (fewer for shorter ones). Each heading names a topic taught or a case worked, in plain words. Each section has 3-8 points. A point is one complete, specific sentence a student can revise from: a definition, a rule, a framework with its parts, a worked example with its numbers, a case and what it showed, a comparison, or advice the instructor gave. Keep names, figures and examples exactly as the instructor said them. Cover the whole class from start to end: do not stop after the first half, and do not spend more points on one stretch than it deserves.
- Every exercise, simulation, role-play, case study or worked problem gets its own section. Record what each team or person did, the specific numbers they used (prices, valuations, percentages, quantities) and what happened or what it showed. Do not shrink an exercise to one vague line: its numbers and its outcome are exactly what a student will want later.
- Keep the figures the instructor gave. Prefer the real numbers over words like "high" or "several".
- Be thorough: aim for roughly one point for every two minutes of class. When the instructor lists several things (types, schemes, countries, steps, frameworks) name them all. Include what the instructor said the course will cover and what comes next, and the closing takeaways. Check that your last sections reflect the END of the class as well as the start.
- "keyTerms": 6-12 terms or frameworks introduced, each with a one-line meaning as used in this class.
- "nextSteps": assignments, preparation, deadlines or projects the instructor set. An empty list if there were none. Do not invent any.
- "revisionQuestions": 4-6 questions a student could answer using only these notes.

RULES:
- Use only what is in the transcript. Never add facts, numbers, names or examples that were not said, and never pad with general knowledge about the subject.
- Keep how the instructor frames the course or the session: its purpose, what it will and will not cover, what is expected of students, the advice given, the definitions of key words, and what comes next. Leave out only greetings, attendance, breaks, tech problems and small talk. Keep logistics when they are deadlines or tasks.
- The SLIDE DECK, when given, is the instructor's own material. Use it for the exact spelling of terms, names and frameworks, for definitions, for the figures on the slides, and for the structure of each topic. Use the TRANSCRIPT for what was actually said, argued, asked and worked through in class. Where the two agree, write the richer version. Where the deck has something the instructor clearly did not cover, leave it out; where the class went beyond the deck, keep it. A mis-heard term in the transcript should be written as the deck spells it.
- Write for a student who missed the class: clear, plain language, no filler, and do not start every line with "the instructor said".
${fixes}
${info.resources ? `COURSE RESOURCES FROM NEXUS (the course outline and reading list: use them for the right names of topics, people and frameworks and for what this session was meant to cover; do not copy in anything the class did not actually teach):\n${info.resources.slice(0, 12_000)}\n\n` : ""}${info.deck ? `SLIDE DECK:
${info.deck.slice(0, 60_000)}

` : ""}TRANSCRIPT:
${transcript}`;
}

export async function generateNotes(info: ClassInfo, transcript: string, feedback?: Feedback): Promise<NotesDoc> {
  const doc = await askJson<NotesDoc>({ prompt: writerPrompt(info, transcript, feedback), schema: SCHEMA, temperature: 0.2 });
  const trim = (s: string) => String(s ?? "").replace(/\s+/g, " ").trim();
  const cap = (s: string) => trim(s).replace(/^[a-z]/, (c) => c.toUpperCase());
  return {
    title: cap(doc.title),
    recap: trim(doc.recap),
    sections: (doc.sections ?? []).map((s) => ({ heading: cap(s.heading), points: (s.points ?? []).map(cap).filter(Boolean) })).filter((s) => s.heading && s.points.length),
    keyTerms: (doc.keyTerms ?? []).map((k) => ({ term: trim(k.term), meaning: trim(k.meaning) })).filter((k) => k.term && k.meaning),
    nextSteps: (doc.nextSteps ?? []).map(trim).filter(Boolean),
    revisionQuestions: (doc.revisionQuestions ?? []).map(trim).filter(Boolean),
  };
}

/** The notes as plain markdown: what the judge reads, and what a student can copy. */
export function notesToMarkdown(n: NotesDoc): string {
  const out = [`# ${n.title}`, "", n.recap, ""];
  for (const s of n.sections) out.push(`## ${s.heading}`, ...s.points.map((p) => `- ${p}`), "");
  if (n.keyTerms.length) out.push("## Key terms", ...n.keyTerms.map((k) => `- **${k.term}**: ${k.meaning}`), "");
  if (n.nextSteps.length) out.push("## Next steps", ...n.nextSteps.map((p) => `- ${p}`), "");
  if (n.revisionQuestions.length) out.push("## Check yourself", ...n.revisionQuestions.map((q, i) => `${i + 1}. ${q}`), "");
  return out.join("\n");
}
