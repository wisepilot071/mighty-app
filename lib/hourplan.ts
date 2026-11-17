/**
 * The hour-by-hour planner.
 *
 * Each day is cut into clock hours from 7 am to the student's own end of day. An hour is a class, a break, or free.
 * Free hours can be planned two ways: the student writes what they will do ("my plan"), or takes a suggestion.
 * The suggestion shares out the student's weekly study target between this term's subjects (more for focus
 * subjects, for subjects with classes or work due this week, and for weak areas) and places those hours in the
 * free time, soonest-due first. Everything here is worked out from the student's own data; nothing is guessed.
 */
import { and, eq, gte, lte, or } from "drizzle-orm";
import { db, schema } from "./db";
import type { User } from "./auth";
import { cleanCourseTitle } from "./nexus-sync";
import { findLacking, practiceFor } from "./insights";
import { upcomingExams, type Exam } from "./key-dates";
import { getSnapshot } from "./snapshot";
import { addDaysISO, istNow, toHHMM, toMinutes, todayISO, weekdayLabel, withLunch } from "./time";

const DAY_START_HOUR = 7;
export const PLAN_DAYS = 7;

export interface HourEntry {
  subjectId: string | null;
  subject: string | null;
  color: string | null;
  note: string;
  source: "MINE" | "SUGGESTED";
  done: boolean;
}
export interface Suggestion {
  subjectId: string | null;
  subject: string;
  color: string;
  note: string;
  why: string;
}
export interface HourSlot {
  start: string;
  end: string;
  /** "off" = before the student's own study hours (they chose them in onboarding / Settings) */
  kind: "free" | "class" | "break" | "off";
  label: string | null;
  /** the classes in this hour with their exact times, so a class can be shown as one block */
  classes?: { title: string; start: string; end: string }[];
  /** already over (today only) */
  past: boolean;
  /** the hour is completely over, so it can be ticked off */
  ended: boolean;
  mine: HourEntry | null;
  suggestion: Suggestion | null;
}
export interface DayPlan {
  date: string;
  weekday: string;
  isToday: boolean;
  slots: HourSlot[];
  freeHours: number;
  suggestedHours: number;
  plannedHours: number;
  classes: number;
}
export interface SubjectWeek {
  id: string;
  name: string;
  color: string;
  priority: string;
  suggestedHours: number;
  plannedHours: number;
  why: string;
}
export interface WeekPlan {
  days: DayPlan[];
  subjects: SubjectWeek[];
  totalSuggested: number;
  totalPlanned: number;
  totalFree: number;
  targetHours: number;
  /** the start of the student's own study window (Settings), HH:MM */
  studyStart: string;
  /** the end of the student's own study window, HH:MM */
  studyEnd: string;
  pickable: { id: string; name: string; color: string }[];
}

type Subject = typeof schema.subjects.$inferSelect;

const norm = (s: string) => cleanCourseTitle(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** Which of the student's subjects a calendar entry belongs to, if any ("Economics with Rounak" -> Economics Mastery). */
export function subjectForEvent(title: string, subjects: Subject[]): Subject | null {
  const t = norm(title);
  if (!t) return null;
  const exact = subjects.find((s) => norm(s.name) === t);
  if (exact) return exact;
  const prefix = subjects.filter((s) => {
    const n = norm(s.name);
    return n.startsWith(t + " ") || t.startsWith(n + " ");
  });
  if (prefix.length === 1) return prefix[0];
  const first = t.split(" ")[0];
  const byFirst = first.length >= 4 ? subjects.filter((s) => norm(s.name).split(" ")[0] === first) : [];
  return byFirst.length === 1 ? byFirst[0] : null;
}

const BASE: Record<string, number> = { P0: 3, P1: 2, P2: 1, P3: 0.5 };

function largestRemainder(shares: number[], total: number, caps?: number[]): number[] {
  const sum = shares.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total <= 0) return shares.map(() => 0);
  const raw = shares.map((s) => (s / sum) * total);
  const out = raw.map((r, i) => Math.min(Math.floor(r), caps?.[i] ?? Infinity));
  let left = Math.round(total) - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let pass = 0; pass < 6 && left > 0; pass++) {
    for (const [, i] of order) {
      if (left <= 0) break;
      if (out[i] < (caps?.[i] ?? Infinity) && shares[i] > 0) {
        out[i]++;
        left--;
      }
    }
  }
  return out;
}

/** "Mon 23 Nov": exams can be more than a week away, so the weekday alone is not enough */
const examDay = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const dayName = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });

export async function buildWeek(user: User): Promise<WeekPlan> {
  const today = todayISO();
  const end = addDaysISO(today, PLAN_DAYS - 1);
  const nowMin = toMinutes(istNow().slice(11, 16));
  const { startHour: gridStart, endHour } = gridHours(user);
  const windowEnd = toMinutes(user.dailyEndTime);
  const eveningFrom = Math.floor(toMinutes(user.earliestStudyStart) / 60);
  const windowStart = toMinutes(user.earliestStudyStart);

  const [subjects, events, tasks, mineRows, lacking, exams] = await Promise.all([
    db.select().from(schema.subjects).where(and(eq(schema.subjects.userId, user.id), eq(schema.subjects.archived, false))),
    db.select().from(schema.calendarEvents).where(and(eq(schema.calendarEvents.userId, user.id), eq(schema.calendarEvents.confirmed, true), gte(schema.calendarEvents.date, today), lte(schema.calendarEvents.date, addDaysISO(end, 1)))),
    db
      .select()
      .from(schema.tasks)
      .where(and(eq(schema.tasks.userId, user.id), or(eq(schema.tasks.status, "NOT_STARTED"), eq(schema.tasks.status, "IN_PROGRESS")), gte(schema.tasks.deadline, today), lte(schema.tasks.deadline, addDaysISO(end, 3)))),
    db.select().from(schema.planHours).where(and(eq(schema.planHours.userId, user.id), gte(schema.planHours.date, today), lte(schema.planHours.date, end))),
    findLacking(user.id).catch(() => []),
    getSnapshot(user.id).then((snap) => upcomingExams(user.id, snap, PLAN_DAYS + 7)).catch(() => [] as Exam[]),
  ]);
  const current = subjects.filter((s) => !user.currentTerm || !s.term || s.term === user.currentTerm);
  const byId = new Map(subjects.map((s) => [s.id, s]));

  // ── the grid: every clock hour of every day
  const days: DayPlan[] = [];
  const classSubjects = new Map<string, Set<string>>(); // date -> subject ids with a class that day
  for (let d = 0; d < PLAN_DAYS; d++) {
    const date = addDaysISO(today, d);
    const dayEvents = events.filter((e) => e.date === date);
    const withClass = new Set<string>();
    for (const e of dayEvents) {
      const s = subjectForEvent(e.title, current);
      if (s) withClass.add(s.id);
    }
    classSubjects.set(date, withClass);
    const slots: HourSlot[] = [];
    for (let h = gridStart; h < endHour; h++) {
      const a = h * 60;
      const b = a + 60;
      const overlap = (s: string, e: string) => Math.max(0, Math.min(b, toMinutes(e)) - Math.max(a, toMinutes(s)));
      const inClass = dayEvents.filter((e) => overlap(e.startTime, e.endTime) >= 30);
      const onBreak = withLunch(user.protectedBreaks).filter((br) => overlap(br.start, br.end) >= 30);
      // a suggestion saved earlier is dropped from lunch; the student's own writing stays
      const row = mineRows.find((r) => r.date === date && r.start === toHHMM(a) && !(r.source === "SUGGESTED" && a >= 13 * 60 && b <= 14 * 60));
      const subj = row?.subjectId ? byId.get(row.subjectId) : null;
      slots.push({
        start: toHHMM(a),
        end: toHHMM(Math.min(b, 1439)), // the last hour of the day runs 11:00-11:59 PM
        // hours before the student's own study window are never planned for them (unless they planned it themselves)
        kind: inClass.length ? "class" : onBreak.length ? "break" : (a + 30 <= windowStart || b - 30 >= windowEnd) && !row ? "off" : "free",
        label: inClass.length ? [...new Set(inClass.map((e) => cleanCourseTitle(e.title)))].join(" / ") : onBreak.length ? onBreak.map((x) => x.label).join(" / ") : null,
        classes: inClass.length ? inClass.map((e) => ({ title: cleanCourseTitle(e.title), start: e.startTime, end: e.endTime })) : undefined,
        ended: d === 0 && Math.min(b, 1439) <= nowMin,
        past: d === 0 && b - nowMin < 30, // less than half the hour is left
        mine: row ? { subjectId: row.subjectId, subject: subj?.name ?? null, color: subj?.color ?? null, note: row.note, source: row.source === "SUGGESTED" ? "SUGGESTED" : "MINE", done: row.done } : null,
        suggestion: null,
      });
    }
    days.push({ date, weekday: weekdayLabel(date), isToday: d === 0, slots, freeHours: slots.filter((s) => s.kind === "free" && !s.past).length, suggestedHours: 0, plannedHours: slots.filter((s) => s.mine).length, classes: dayEvents.length });
  }

  // ── how many hours each subject deserves this week
  const weak = new Map<string, string>();
  for (const l of lacking) if (!weak.has(l.area)) weak.set(l.area, l.reason);
  const classesThisWeek = (id: string) => days.filter((d) => classSubjects.get(d.date)?.has(id)).length;
  // exams: one for a subject ("Operations mid-term") or for the whole cohort ("Mid Term Exam")
  const examsBySubject = new Map<string, Exam>();
  const cohortExams: Exam[] = [];
  for (const e of exams) {
    const s = (e.course ? subjectForEvent(e.course, current) : null) ?? subjectForEvent(e.title, current);
    if (s) {
      if (!examsBySubject.has(s.id)) examsBySubject.set(s.id, e);
    } else cohortExams.push(e);
  }
  const cohortExam = cohortExams[0] ?? null;
  const daysUntil = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400e3);
  const dueFor = (id: string) => tasks.filter((t) => t.subjectId === id && t.deadline).sort((x, y) => x.deadline!.localeCompare(y.deadline!))[0] ?? null;

  const info = current.map((s) => {
    const classes = classesThisWeek(s.id);
    const due = dueFor(s.id);
    const weakWhy = weak.get(s.name) ?? null;
    const exam = examsBySubject.get(s.id) ?? null;
    const examIn = exam ? daysUntil(today, exam.date) : null;
    // a cohort-wide exam week lifts every subject that is being taught right now
    const cohort = cohortExam && classes > 0 && daysUntil(today, cohortExam.date) <= 10 ? cohortExam : null;
    let weight = (BASE[s.priority] ?? 1) * (1 + 0.35 * Math.min(classes, 4)) + (due ? 1.5 : 0) + (weakWhy ? 0.6 : 0);
    if (examIn !== null) weight += examIn <= 3 ? 6 : examIn <= 7 ? 4 : 2;
    if (cohort) weight += 1;
    if (!classes && !due && !weakWhy && examIn === null && (s.priority === "P2" || s.priority === "P3")) weight *= 0.2;
    const why = [exam ? `Exam ${examDay(exam.date)}` : null, s.priority === "P0" ? "Focus subject" : s.priority === "P1" ? "Needs extra work" : null, due ? `"${due.title}" due ${dayName(due.deadline!)}` : null, cohort ? `${cohort.title} ${examDay(cohort.date)}` : null, classes ? `${classes} class day${classes === 1 ? "" : "s"} this week` : null, weakWhy]
      .filter(Boolean)
      .join(" · ");
    return { s, classes, due, weakWhy, exam, cohort, weight, why: why || "No class or deadline this week" };
  });

  const targetHours = Math.min(35, Math.max(4, Math.round(user.weeklyTargetMinutes / 60)));

  // ── which free hours to use: a few a day, evenings on class days, spread out on free days
  const chosen = new Map<string, HourSlot[]>();
  const caps = days.map((d) => Math.min(d.freeHours, d.classes > 0 ? 3 : 5));
  const perDay = largestRemainder(caps, Math.min(targetHours, caps.reduce((a, b) => a + b, 0)), caps);
  days.forEach((d, i) => {
    const free = d.slots.filter((s) => s.kind === "free" && !s.past);
    const hour = (s: HourSlot) => toMinutes(s.start) / 60;
    const rank = (s: HourSlot) => {
      const h = hour(s);
      if (d.classes > 0) return h >= eveningFrom ? h - eveningFrom : h >= 9 ? 20 + h : 60 + h;
      return h >= 10 && h < 13 ? h - 10 : h >= 15 && h < 20 ? 5 + (h - 15) : h >= 9 && h < 22 ? 20 + h : 60 + h;
    };
    const picked: HourSlot[] = [];
    for (const s of [...free].sort((x, y) => rank(x) - rank(y))) {
      if (picked.length >= perDay[i]) break;
      const h = hour(s);
      // no third hour in a row: a break does more than a third hour does
      const run = (dir: 1 | -1) => {
        let n = 0;
        while (picked.some((p) => hour(p) === h + dir * (n + 1))) n++;
        return n;
      };
      if (run(1) + run(-1) >= 2) continue;
      picked.push(s);
    }
    chosen.set(d.date, picked.sort((x, y) => x.start.localeCompare(y.start)));
  });
  const slotCount = [...chosen.values()].reduce((n, l) => n + l.length, 0);

  // raising the weights sharpens the split, so a subject with work due clearly gets more than one that is idle
  const hours = largestRemainder(info.map((x) => Math.pow(x.weight, 1.6)), slotCount);
  const remaining = new Map(info.map((x, i) => [x.s.id, hours[i]]));

  // ── put subjects into the chosen hours, most pressing first, without filling a day with one subject
  const used = new Map<string, number>(); // subject -> times suggested so far (rotates the practice idea)
  for (const d of days) {
    const today_ = classSubjects.get(d.date) ?? new Set<string>();
    const tomorrow = classSubjects.get(addDaysISO(d.date, 1)) ?? new Set<string>();
    const onDay = new Map<string, number>();
    for (const slot of chosen.get(d.date) ?? []) {
      let best: (typeof info)[number] | null = null;
      let bestScore = -Infinity;
      for (const x of info) {
        const left = remaining.get(x.s.id) ?? 0;
        if (left <= 0) continue;
        const daysToDue = x.due ? Math.max(0, Math.round((Date.parse(x.due.deadline!) - Date.parse(d.date)) / 86400e3)) : null;
        if (x.due && x.due.deadline! < d.date && left <= 0) continue;
        const afterClass = today_.has(x.s.id) && toMinutes(slot.start) >= eveningFrom * 60 - 120;
        const daysToExam = x.exam && x.exam.date > d.date ? daysUntil(d.date, x.exam.date) : null;
        const score = left + (daysToDue !== null ? 6 / (daysToDue + 1) : 0) + (daysToExam !== null ? 8 / daysToExam : 0) + (afterClass ? 2 : 0) + (tomorrow.has(x.s.id) ? 1 : 0) + (x.s.priority === "P0" ? 3 : x.s.priority === "P1" ? 1.5 : 0) - (onDay.get(x.s.id) ?? 0) * 4;
        if (score > bestScore) {
          bestScore = score;
          best = x;
        }
      }
      if (!best) break;
      const x = best;
      remaining.set(x.s.id, (remaining.get(x.s.id) ?? 0) - 1);
      onDay.set(x.s.id, (onDay.get(x.s.id) ?? 0) + 1);
      const n = used.get(x.s.id) ?? 0;
      used.set(x.s.id, n + 1);
      const dueStill = x.due && x.due.deadline! >= d.date ? x.due : null;
      const routines = x.s.recurringRequirements?.length ? x.s.recurringRequirements : null;
      const ideas = practiceFor(x.s.name);
      const idea = ideas[n % ideas.length];
      let note: string;
      let why: string;
      // revise for an exam in the days before it (never on the exam day itself), unless work is due sooner
      const examAhead = x.exam && x.exam.date > d.date && daysUntil(d.date, x.exam.date) <= 7 ? x.exam : null;
      const cohortAhead = !examAhead && x.cohort && x.cohort.date > d.date && daysUntil(d.date, x.cohort.date) <= 7 ? x.cohort : null;
      if (examAhead && !(dueStill && dueStill.deadline! < examAhead.date)) {
        const daysLeft = daysUntil(d.date, examAhead.date);
        note = daysLeft === 1
          ? `Last look before tomorrow's ${examAhead.title}: go over your key terms and answer the "Check yourself" questions in Notes without looking.`
          : `Revise for the ${examAhead.title} on ${examDay(examAhead.date)}: reread one class's notes, then answer its "Check yourself" questions without looking.`;
        why = `Exam ${daysLeft === 1 ? "tomorrow" : examDay(examAhead.date)}`;
      } else if (cohortAhead && !dueStill) {
        note = `Revise ${x.s.name} for the ${cohortAhead.title} on ${examDay(cohortAhead.date)}: reread one class's notes, then test yourself with its "Check yourself" questions.`;
        why = `${cohortAhead.title} ${examDay(cohortAhead.date)}`;
      } else if (dueStill) {
        note = `Work on "${dueStill.title}"${n > 0 ? ": finish and check it" : ": get the first draft done"}.`;
        why = `Due ${dueStill.deadline === d.date ? "today" : dayName(dueStill.deadline!)}`;
      } else if (today_.has(x.s.id)) {
        note = `Review today's ${x.s.name} class: reread the notes, then write the 5 key points from memory.`;
        why = "You have this class today";
      } else if (tomorrow.has(x.s.id)) {
        note = `Get ready for tomorrow's ${x.s.name} class: skim the last session's notes and list 3 questions to ask.`;
        why = "Class tomorrow";
      } else if (routines) {
        note = routines[n % routines.length];
        why = x.s.priority === "P0" ? "Your focus subject" : "Your own routine for this subject";
      } else {
        note = `${idea.skill}: ${idea.activity}`;
        why = x.weakWhy ?? (x.s.priority === "P0" ? "Your focus subject" : x.s.priority === "P1" ? "You marked this for extra work" : "Keeps this subject moving");
      }
      slot.suggestion = { subjectId: x.s.id, subject: x.s.name, color: x.s.color, note, why };
    }
    d.suggestedHours = d.slots.filter((s) => s.suggestion).length;
  }

  // ── the week at a glance
  const planned = new Map<string, number>();
  for (const r of mineRows) if (r.subjectId) planned.set(r.subjectId, (planned.get(r.subjectId) ?? 0) + 1);
  const suggested = new Map<string, number>();
  for (const d of days) for (const s of d.slots) if (s.suggestion?.subjectId) suggested.set(s.suggestion.subjectId, (suggested.get(s.suggestion.subjectId) ?? 0) + 1);
  const rows: SubjectWeek[] = info
    .map((x) => ({ id: x.s.id, name: x.s.name, color: x.s.color, priority: x.s.priority, suggestedHours: suggested.get(x.s.id) ?? 0, plannedHours: planned.get(x.s.id) ?? 0, why: x.why }))
    .filter((r) => r.suggestedHours > 0 || r.plannedHours > 0)
    .sort((a, b) => b.suggestedHours - a.suggestedHours || b.plannedHours - a.plannedHours || a.name.localeCompare(b.name));

  return {
    days,
    subjects: rows,
    totalSuggested: days.reduce((n, d) => n + d.suggestedHours, 0),
    totalPlanned: mineRows.length,
    totalFree: days.reduce((n, d) => n + d.freeHours, 0),
    targetHours,
    studyStart: user.earliestStudyStart,
    studyEnd: user.dailyEndTime,
    pickable: current.map((s) => ({ id: s.id, name: s.name, color: s.color })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** The clock hours shown on a day: from 7 am (or earlier, for an early starter) to the end of the student's day. */
function gridHours(user: User): { startHour: number; endHour: number } {
  const startHour = Math.min(DAY_START_HOUR, Math.floor(toMinutes(user.earliestStudyStart) / 60));
  const endHour = Math.min(24, Math.max(startHour + 1, Math.ceil(toMinutes(user.dailyEndTime) / 60)));
  return { startHour, endHour };
}

/** The clock hours a student may plan on a given day (used to check what a request asks for). */
export function validSlot(user: User, start: string): boolean {
  const m = toMinutes(start);
  const { startHour, endHour } = gridHours(user);
  return m % 60 === 0 && m / 60 >= startHour && m / 60 < endHour;
}

/**
 * Did the student do what they planned? Counts the planned hours whose time has already gone by, today and over the
 * last seven days, against the ones they ticked off. Hours still ahead are not held against anyone.
 */
export async function followThrough(userId: string): Promise<{ todayDone: number; todayDue: number; weekDone: number; weekDue: number }> {
  const today = todayISO();
  const nowHM = istNow().slice(11, 16);
  const rows = await db.select().from(schema.planHours).where(and(eq(schema.planHours.userId, userId), gte(schema.planHours.date, addDaysISO(today, -6)), lte(schema.planHours.date, today)));
  const due = rows.filter((r) => r.date < today || r.end <= nowHM);
  return {
    todayDone: due.filter((r) => r.date === today && r.done).length,
    todayDue: due.filter((r) => r.date === today).length,
    weekDone: due.filter((r) => r.done).length,
    weekDue: due.length,
  };
}
