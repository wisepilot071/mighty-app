import { and, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "./db";
import { kvGet } from "./kv";
import type { MesaSnapshot } from "./mesa";
import { subjectNameForCourse, istDate, istNow } from "./mesa-sync";
import { subtractIntervals, toMinutes, toHHMM, addDaysISO, weekdayLabel } from "./time";

export interface DayGap {
  date: string;
  weekday: string;
  events: { title: string; start: string; end: string }[];
  blocks: { start: string; end: string; minutes: number }[];
  freeMinutes: number;
}

export interface Lacking {
  area: string;
  severity: "critical" | "high" | "medium";
  reason: string;
  evidence: string[];
}

export interface PracticeSlot {
  date: string;
  weekday: string;
  start: string;
  end: string;
  minutes: number;
  area: string;
  skill: string;
  activity: string;
}

export interface MentorSuggestion {
  who: string;
  course: string;
  linkedin: string | null;
  why: string;
}

const PRACTICE: Record<string, { skill: string; activity: string }[]> = {
  "Operations & Supply Chain": [
    { skill: "Flow, queues and inventory", activity: "Redo one numerical from class (Little's Law or an inventory problem) without notes, then write the rule you used in one line." },
    { skill: "Case decisions", activity: "Take the AI x Ops hackathon feedback: list the 7 bookings you wrongly cleared and write the check that would have caught each." },
  ],
  "First Principles Lab": [
    { skill: "Reasoning from first principles", activity: "Pick the last case from class and rebuild the argument in 5 lines: the facts, the assumptions, and what would change the answer." },
  ],
  Data: [
    { skill: "Excel/SQL filtering & conditional sums", activity: "Redo 5 questions from your mid-term on the Zepto/Rapido dataset: exclude cancelled rows before summing revenue, write the formula, then check against the answer." },
    { skill: "Counting & aggregation (COUNTIFS, SUMIFS, pivots)", activity: "Build one pivot table from a fresh dataset and answer 4 'how many / how much per city' questions without notes." },
  ],
  Finance: [
    { skill: "Ratio analysis & valuation basics", activity: "Solve 6 problems (profitability ratios, DuPont) from memory, then review each mistake and write the rule you missed." },
    { skill: "Explain-it-back", activity: "Explain ROE = margin × turnover × leverage out loud in 60 seconds without notes." },
  ],
  Entrepreneurship: [
    { skill: "Go-to-market foundations", activity: "Narrow your ICP to one segment, write a JTBD statement, and pick one channel with a reason; ask 3 real people for a pre-order or commitment." },
    { skill: "Market sizing & competitor analysis", activity: "Do a TAM/SAM/SOM estimate and compare 3 alternatives (board games, camps, apps) in a one-page table." },
  ],
  "The Art of Selling": [
    { skill: "Discovery & objection handling", activity: "Role-play a 10-minute discovery call with a friend, then rehearse 3 objections and your responses." },
  ],
  "Power of Communication": [
    { skill: "Structured speaking", activity: "Record a 1-minute pitch with a 3-step story structure, play it back, and cut 20% of the words." },
  ],
  "Business Framework": [
    { skill: "Framework application", activity: "Apply one framework (e.g. 5 Forces) to a company you follow and write 5 bullet insights." },
  ],
  "AI & Its Applications": [
    { skill: "Prompting & RAG building", activity: "Build or extend your RAG demo: chunk a document, retrieve top-3, and test 5 questions." },
  ],
};

const GENERAL = { skill: "Term 2 preparation", activity: "Skim the first-week material for your Term 2 courses (AI, Data 102, SQL, Growth) and list 3 questions to bring to class." };

function snapshot(): MesaSnapshot | null {
  return kvGet<MesaSnapshot>("mesa_snapshot");
}

export function weekGaps(userId: string, days = 7, dayStart = "09:00", dayEnd = "23:00"): DayGap[] {
  const user = db.select().from(schema.users).where(eq(schema.users.id, userId)).get();
  if (!user) return [];
  const today = istDate(new Date());
  const nowMin = toMinutes(istNow().slice(11, 16));
  const end = addDaysISO(today, days - 1);
  const events = db
    .select()
    .from(schema.calendarEvents)
    .where(and(eq(schema.calendarEvents.userId, userId), eq(schema.calendarEvents.confirmed, true), gte(schema.calendarEvents.date, today), lte(schema.calendarEvents.date, end)))
    .all();

  const out: DayGap[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDaysISO(today, i);
    const dayEvents = events.filter((e) => e.date === date);
    const start = i === 0 ? Math.max(toMinutes(dayStart), Math.ceil(nowMin / 15) * 15) : toMinutes(dayStart);
    const busy = [
      ...dayEvents.map((e) => ({ start: toMinutes(e.startTime), end: toMinutes(e.endTime) })),
      ...user.protectedBreaks.map((b) => ({ start: toMinutes(b.start), end: toMinutes(b.end) })),
    ];
    const free = start < toMinutes(dayEnd) ? subtractIntervals({ start, end: toMinutes(dayEnd) }, busy).filter((f) => f.end - f.start >= 30) : [];
    out.push({
      date,
      weekday: weekdayLabel(date),
      events: dayEvents.map((e) => ({ title: e.title, start: e.startTime, end: e.endTime })),
      blocks: free.map((f) => ({ start: toHHMM(f.start), end: toHHMM(f.end), minutes: f.end - f.start })),
      freeMinutes: free.reduce((s, f) => s + (f.end - f.start), 0),
    });
  }
  return out;
}

export function findLacking(): Lacking[] {
  const snap = snapshot();
  if (!snap) return [];
  const items: Lacking[] = [];

  for (const g of snap.grades) {
    const area = subjectNameForCourse(g.course) ?? g.course;
    const evidence: string[] = [];
    if (g.maxMarks) {
      const pct = (g.marks / g.maxMarks) * 100;
      if (pct >= 75) continue;
      const wrong = (g.feedback ?? "").split("\n").filter((l) => l.trim().startsWith("✗")).slice(0, 3).map((l) => l.trim());
      const lowScores = [...(g.feedback ?? "").matchAll(/([A-Za-z&,' ]+?)\s(\d)\/5/g)].filter((m) => Number(m[2]) <= 2).map((m) => `${m[1].trim()} ${m[2]}/5`);
      evidence.push(...wrong, ...lowScores);
      items.push({
        area,
        severity: pct < 40 ? "critical" : pct < 65 ? "high" : "medium",
        reason: `${g.assignment}: ${g.marks}/${g.maxMarks} (${pct.toFixed(0)}%)`,
        evidence,
      });
    } else {
      items.push({ area, severity: "medium", reason: `${g.assignment}: scored ${g.marks} (max marks not published — check against the class average)`, evidence });
    }
  }

  for (const a of snap.attendance) {
    if (a.percentage >= 80) continue;
    items.push({
      area: subjectNameForCourse(a.course) ?? a.course,
      severity: a.percentage < 75 ? "high" : "medium",
      reason: `Attendance ${a.percentage}% (${a.attended}/${a.total})`,
      evidence: [],
    });
  }

  const now = Date.now();
  for (const u of snap.unsubmitted) {
    if (!u.dueAt || new Date(u.dueAt).getTime() < now) continue;
    const hrs = (new Date(u.dueAt).getTime() - now) / 3600e3;
    items.push({
      area: subjectNameForCourse(u.course) ?? u.course ?? "General",
      severity: hrs <= 24 ? "critical" : "high",
      reason: `Not submitted: ${u.title} (due in ${hrs < 48 ? `${Math.round(hrs)}h` : `${Math.round(hrs / 24)}d`})`,
      evidence: [],
    });
  }

  const rank = { critical: 0, high: 1, medium: 2 };
  return items.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export function suggestMentors(lacking: Lacking[]): { people: MentorSuggestion[]; events: { title: string; postedAt: string }[] } {
  const snap = snapshot();
  if (!snap) return { people: [], events: [] };
  const seen = new Set<string>();
  const people: MentorSuggestion[] = [];
  for (const l of lacking) {
    if (l.severity === "medium" && people.length >= 3) continue;
    const course = snap.courses.find((c) => c.instructor && subjectNameForCourse(c.title) === l.area && c.term === "Term 1") ??
      snap.courses.find((c) => c.instructor && subjectNameForCourse(c.title) === l.area);
    if (!course?.instructor || seen.has(course.instructor)) continue;
    seen.add(course.instructor);
    people.push({ who: course.instructor, course: course.title, linkedin: course.instructorLinkedIn, why: `${l.area} — ${l.reason}` });
  }
  const events = snap.announcements.filter((a) => /mentor|mixer|viva|office hours/i.test(a.title)).slice(0, 4);
  return { people, events };
}

export function buildPracticePlan(userId: string, gaps: DayGap[], lacking: Lacking[]): PracticeSlot[] {
  const areas = lacking.length ? [...new Set(lacking.map((l) => l.area))] : [];
  const queue: { area: string; skill: string; activity: string }[] = [];
  // Weakest areas get more sessions; round-robin through their templates.
  areas.slice(0, 5).forEach((area, idx) => {
    const templates = PRACTICE[area] ?? [];
    const rounds = Math.min(templates.length, idx === 0 ? 3 : idx < 3 ? 2 : 1);
    for (let r = 0; r < rounds; r++) queue.push({ area, ...templates[r] });
  });
  if (queue.length === 0) queue.push({ area: "General", ...GENERAL });

  const plan: PracticeSlot[] = [];
  let qi = 0;
  for (const day of gaps) {
    let sessions = 0;
    let minutes = 0;
    const maxSessions = day.freeMinutes > 500 ? 3 : 2;
    for (const b of day.blocks) {
      let cursor = toMinutes(b.start) + 10; // 10-minute breathing gap before each block
      const end = Math.min(toMinutes(b.end), toMinutes("22:30")); // never schedule practice into late night
      while (end - cursor >= 40 && sessions < maxSessions && minutes < 150 && qi < queue.length) {
        const len = Math.min(50, end - cursor);
        const q = queue[qi++];
        plan.push({ date: day.date, weekday: day.weekday, start: toHHMM(cursor), end: toHHMM(cursor + len), minutes: len, ...q });
        cursor += len + 10;
        sessions++;
        minutes += len;
      }
    }
  }
  return plan;
}

export function buildInsights(userId: string) {
  const gaps = weekGaps(userId);
  const lacking = findLacking();
  const mentors = suggestMentors(lacking);
  const practice = buildPracticePlan(userId, gaps, lacking);
  const snap = snapshot();
  return { gaps, lacking, mentors, practice, syncedAt: snap?.syncedAt ?? null };
}
