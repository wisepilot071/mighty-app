import { and, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "./db";
import { getSnapshot } from "./snapshot";
import { cleanCourseTitle } from "./nexus-sync";
import { subtractIntervals, toMinutes, toHHMM, addDaysISO, weekdayLabel, istDate, istNow, withLunch } from "./time";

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

interface Template {
  skill: string;
  activity: string;
}

/** Practice ideas by kind of subject; anything else gets the generic active-recall template. */
const TEMPLATES: [RegExp, Template[]][] = [
  [
    /data|sql|analytic/i,
    [
      { skill: "Filtering and aggregation", activity: "Redo 5 questions from your last graded work: exclude the rows that should not count before summing, write the formula or query, then check the answer." },
      { skill: "Counting by group", activity: "Build one pivot table or GROUP BY query from a fresh dataset and answer 4 'how many / how much per group' questions without notes." },
    ],
  ],
  [
    /financ|account/i,
    [
      { skill: "Ratio analysis and valuation basics", activity: "Solve 6 problems from memory, then review each mistake and write the rule you missed." },
      { skill: "Explain-it-back", activity: "Explain one core formula out loud in 60 seconds without notes." },
    ],
  ],
  [
    /operation|supply|logistic/i,
    [
      { skill: "Flow, queues and inventory", activity: "Redo one numerical from class without notes, then write the rule you used in one line." },
      { skill: "Case decisions", activity: "Take the last case or hackathon feedback: list what you got wrong and write the check that would have caught each." },
    ],
  ],
  [
    /communicat|speak|brand/i,
    [{ skill: "Structured speaking", activity: "Record a 1-minute explanation with a 3-step structure, play it back, and cut 20% of the words." }],
  ],
  [
    /sales|selling|b2b/i,
    [{ skill: "Discovery and objection handling", activity: "Role-play a 10-minute discovery call with a friend, then rehearse 3 objections and your responses." }],
  ],
  [
    /first principles|strateg|framework/i,
    [{ skill: "Reasoning from first principles", activity: "Take the last case from class and rebuild the argument in 5 lines: the facts, the assumptions, and what would change the answer." }],
  ],
  [
    /\bai\b|machine|intelligen/i,
    [{ skill: "Prompting and building", activity: "Build or extend a small project: write 5 prompts, test them, and note where each one fails." }],
  ],
];

export function practiceFor(area: string): Template[] {
  const found = TEMPLATES.find(([re]) => re.test(area));
  if (found) return found[1];
  return [{ skill: "Active recall", activity: `Close your notes and write down everything you remember from the last ${area} session, then check what you missed.` }];
}

const GENERAL: Template = { skill: "Course preparation", activity: "Skim the first-week material for your current courses and list 3 questions to bring to class." };

export async function weekGaps(userId: string, days = 7, dayStart = "09:00", dayEnd = "23:00"): Promise<DayGap[]> {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user) return [];
  const today = istDate(new Date());
  const nowMin = toMinutes(istNow().slice(11, 16));
  const end = addDaysISO(today, days - 1);
  const events = await db
    .select()
    .from(schema.calendarEvents)
    .where(and(eq(schema.calendarEvents.userId, userId), eq(schema.calendarEvents.confirmed, true), gte(schema.calendarEvents.date, today), lte(schema.calendarEvents.date, end)));

  const out: DayGap[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDaysISO(today, i);
    const dayEvents = events.filter((e) => e.date === date);
    const start = i === 0 ? Math.max(toMinutes(dayStart), Math.ceil(nowMin / 15) * 15) : toMinutes(dayStart);
    const busy = [
      ...dayEvents.map((e) => ({ start: toMinutes(e.startTime), end: toMinutes(e.endTime) })),
      ...withLunch(user.protectedBreaks).map((b) => ({ start: toMinutes(b.start), end: toMinutes(b.end) })),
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

export async function findLacking(userId: string): Promise<Lacking[]> {
  const snap = await getSnapshot(userId);
  if (!snap) return [];
  const items: Lacking[] = [];
  // Last term's marks and attendance are history: only courses in the term the student is in now count.
  const current = new Set(snap.courses.filter((c) => !snap.currentTerm || c.term === snap.currentTerm).map((c) => cleanCourseTitle(c.title)));
  const thisTerm = (course: string | null) => !snap.currentTerm || (!!course && current.has(cleanCourseTitle(course)));

  for (const g of snap.grades) {
    if (!thisTerm(g.course)) continue;
    const area = cleanCourseTitle(g.course);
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
    if (a.percentage >= 80 || !thisTerm(a.course) || (snap.currentTerm && a.term && a.term !== snap.currentTerm)) continue;
    items.push({
      area: cleanCourseTitle(a.course),
      severity: a.percentage < 75 ? "high" : "medium",
      reason: `Attendance ${a.percentage}% (${a.attended}/${a.total})`,
      evidence: [],
    });
  }

  const now = Date.now();
  for (const u of snap.unsubmitted) {
    if (!u.dueAt || new Date(u.dueAt).getTime() < now || (u.course && !thisTerm(u.course))) continue;
    const hrs = (new Date(u.dueAt).getTime() - now) / 3600e3;
    items.push({
      area: u.course ? cleanCourseTitle(u.course) : "General",
      severity: hrs <= 24 ? "critical" : "high",
      reason: `Not submitted: ${u.title} (due in ${hrs < 48 ? `${Math.round(hrs)}h` : `${Math.round(hrs / 24)}d`})`,
      evidence: [],
    });
  }

  const rank = { critical: 0, high: 1, medium: 2 };
  return items.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export async function suggestMentors(userId: string, lacking: Lacking[]): Promise<{ people: MentorSuggestion[]; events: { title: string; postedAt: string }[] }> {
  const snap = await getSnapshot(userId);
  if (!snap) return { people: [], events: [] };
  const seen = new Set<string>();
  const people: MentorSuggestion[] = [];
  for (const l of lacking) {
    if (l.severity === "medium" && people.length >= 3) continue;
    const matches = snap.courses.filter((c) => c.instructor && cleanCourseTitle(c.title) === l.area);
    const course = snap.currentTerm ? matches.find((c) => c.term === snap.currentTerm) : matches[0];
    if (!course?.instructor || seen.has(course.instructor)) continue;
    seen.add(course.instructor);
    people.push({ who: course.instructor, course: course.title, linkedin: course.instructorLinkedIn, why: `${l.area} — ${l.reason}` });
  }
  const events = snap.announcements.filter((a) => /mentor|mixer|viva|office hours/i.test(a.title)).slice(0, 4);
  return { people, events };
}

export function buildPracticePlan(gaps: DayGap[], lacking: Lacking[]): PracticeSlot[] {
  const areas = lacking.length ? [...new Set(lacking.map((l) => l.area))] : [];
  const queue: { area: string; skill: string; activity: string }[] = [];
  // Weakest areas get more sessions; round-robin through their templates.
  areas.slice(0, 5).forEach((area, idx) => {
    const templates = practiceFor(area);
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

/** What is going well this term: strong attendance and good marks, so students see their strengths first. */
export interface Strength {
  area: string;
  reason: string;
}
export function findStrengths(snap: Awaited<ReturnType<typeof getSnapshot>>): Strength[] {
  if (!snap) return [];
  const current = new Set(snap.courses.filter((c) => !snap.currentTerm || c.term === snap.currentTerm).map((c) => cleanCourseTitle(c.title)));
  const thisTerm = (course: string | null) => !snap.currentTerm || (!!course && current.has(cleanCourseTitle(course)));
  const out = new Map<string, string[]>();
  const add = (area: string, why: string) => out.set(area, [...(out.get(area) ?? []), why]);
  for (const g of snap.grades) {
    if (!thisTerm(g.course) || !g.maxMarks) continue;
    const pct = (g.marks / g.maxMarks) * 100;
    if (pct >= 75) add(cleanCourseTitle(g.course), `${g.assignment}: ${pct.toFixed(0)}%`);
  }
  for (const a of snap.attendance) {
    if (!thisTerm(a.course) || (snap.currentTerm && a.term && a.term !== snap.currentTerm) || a.total < 2) continue;
    if (a.percentage >= 90) add(cleanCourseTitle(a.course), `Attendance ${Math.round(a.percentage)}%`);
  }
  return [...out.entries()].map(([area, why]) => ({ area, reason: why.join(" · ") })).slice(0, 8);
}

export async function buildInsights(userId: string) {
  const [gaps, lacking, snap] = await Promise.all([weekGaps(userId), findLacking(userId), getSnapshot(userId)]);
  const [mentors] = await Promise.all([suggestMentors(userId, lacking)]);
  const practice = buildPracticePlan(gaps, lacking);
  return { gaps, lacking, mentors, practice, strengths: findStrengths(snap), syncedAt: snap?.syncedAt ?? null };
}
