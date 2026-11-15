import { and, eq, inArray, like, or, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { HttpError } from "./http";
import { type MesaNotifications, mesaCall, NexusAuthError, type MesaAnnouncements, type MesaAssignments, type MesaAttendance, type MesaCourse, type MesaCourses, type MesaGrades, type MesaMe, type MesaSchedule, type MesaSnapshot } from "./mesa";
import { getUserToken, markTokenResult } from "./nexus-token";
import { setSnapshot } from "./snapshot";
import { readAnnouncementFacts, type AnnouncementFact } from "./announcement-facts";
import { addDaysISO, istDate, istNow, istTime } from "./time";

/** "Data 102 with Vinay Sharma" -> "Data 102". The student sees course names, not instructor lines. */
export function cleanCourseTitle(title: string): string {
  return title.replace(/\s+with\s+.+$/i, "").replace(/\s+/g, " ").trim() || title;
}

const PALETTE = ["#0ea5e9", "#2563eb", "#f59e0b", "#db2777", "#6366f1", "#ea580c", "#0d9488", "#059669", "#7c3aed", "#e11d48", "#65a30d", "#0891b2"];

const ICON_RULES: [RegExp, string][] = [
  [/data|sql|analytic|statistic/i, "database"],
  [/operation|supply|logistic/i, "truck"],
  [/econom/i, "landmark"],
  [/financ|account/i, "banknote"],
  [/communicat|speak|brand|linkedin|writing/i, "mic"],
  [/\bai\b|machine|intelligen/i, "brain"],
  [/sales|selling|b2b|market/i, "handshake"],
  [/growth/i, "trending-up"],
  [/first principles|think|reason/i, "lightbulb"],
  [/metric|mindset|strateg/i, "gauge"],
  [/startup|entrepreneur|venture|idea|sprint/i, "rocket"],
  [/framework|reader|read/i, "briefcase"],
];
const iconFor = (name: string) => ICON_RULES.find(([re]) => re.test(name))?.[1] ?? "book";

/** The term the student is in now: the term most of their upcoming classes belong to. */
function detectTerm(courses: MesaCourse[], events: MesaSchedule["events"], today: string): string | null {
  const horizon = addDaysISO(today, 14);
  const counts = new Map<string, number>();
  for (const e of events) {
    const d = istDate(e.start);
    if (e.term && d >= today && d <= horizon) counts.set(e.term, (counts.get(e.term) ?? 0) + 1);
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (best) return best;
  const running = courses.find((c) => c.startDate && c.endDate && c.startDate <= today && today <= c.endDate);
  return running?.term ?? null;
}

export interface SyncResult {
  term: string | null;
  subjects: number;
  eventsAdded: number;
  tasksAdded: number;
  tasksClosed: number;
  unsubmitted: number;
}

/**
 * Pulls the student's own data from Nexus (with their own token) and brings the planner in line with it:
 * subjects for the current term's courses, the class calendar, open assignments as tasks, and a snapshot.
 * Never touches anyone else's rows: every write is scoped to `userId`.
 */
/** How long a late-accepted assignment with no cut-off stays in the plan after its due date. */
const LATE_GRACE_MS = 3 * 86400e3;

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ");

export async function syncNexus(userId: string): Promise<SyncResult> {
  const token = await getUserToken(userId);
  const now = new Date();
  const today = istDate(now);
  const iso = (d: string) => `${d}T00:00:00+05:30`;

  // asked for alongside everything else (it used to wait for the rest to finish); a failure here never stops the sync
  const notificationsCall = mesaCall<MesaNotifications>(token, "list_notifications", { limit: 40, sinceDays: 21 }).catch(() => null);
  let me: MesaMe, schedule: MesaSchedule, assignments: MesaAssignments, attendance: MesaAttendance, grades: MesaGrades, courses: MesaCourses, ann: MesaAnnouncements;
  try {
    [me, schedule, assignments, attendance, grades, courses, ann] = await Promise.all([
      mesaCall<MesaMe>(token, "get_me"),
      mesaCall<MesaSchedule>(token, "get_schedule", { from: iso(today), to: iso(addDaysISO(today, 56)) }),
      mesaCall<MesaAssignments>(token, "list_assignments", { status: "all" }),
      mesaCall<MesaAttendance>(token, "get_attendance_summary"),
      mesaCall<MesaGrades>(token, "get_grades"),
      mesaCall<MesaCourses>(token, "list_courses"),
      mesaCall<MesaAnnouncements>(token, "list_announcements", { sinceDays: 45 }),
    ]);
  } catch (err) {
    if (err instanceof NexusAuthError) {
      await markTokenResult(userId, "Nexus rejected the saved token");
      throw new HttpError(401, "Nexus no longer accepts your Nexus MCP token. Add a fresh one in Settings.");
    }
    await markTokenResult(userId, "Nexus could not be reached");
    throw new HttpError(502, "Couldn't reach Nexus just now. Try again in a minute.");
  }

  // notifications are a nice-to-have: a failure here must not stop the sync
  let notifications: NonNullable<MesaSnapshot["notifications"]> = [];
  let unreadNotifications = 0;
  try {
    const n = await notificationsCall;
    if (!n) throw new Error("no notifications");
    unreadNotifications = n.unreadCount ?? 0;
    notifications = (n.notifications ?? []).map((x) => ({ id: x.id, type: x.type, title: decode(String(x.title ?? "")).slice(0, 200), body: decode(String(x.body ?? "")).slice(0, 400), read: !!x.read, createdAt: x.createdAt, courseId: x.links?.courseId ?? null }));
  } catch {
    notifications = [];
  }

  const allCourses = courses.courses ?? [];
  const events = schedule.events ?? [];
  const term = detectTerm(allCourses, events, today);

  // Everything below writes inside one transaction guarded by a per-student lock, so two syncs at once (two tabs,
  // a double-clicked button) run one after the other instead of creating duplicates.
  const out = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
    // ── 1. subjects: one per course in the current term (course ids come from this student's own Nexus account)
    const currentCourses = allCourses.filter((c) => c.term === term && !(c.endDate && c.endDate < addDaysISO(today, -7)));
    const existing = await tx.select().from(schema.subjects).where(eq(schema.subjects.userId, userId));
    const taken = new Set<string>();
    let order = existing.filter((s) => s.nexusCourseId == null && !s.archived).length;
    for (const [i, c] of currentCourses.entries()) {
      let name = cleanCourseTitle(c.title);
      if (taken.has(name.toLowerCase())) name = `${name} (${c.instructor ?? c.title})`;
      taken.add(name.toLowerCase());
      const row = existing.find((s) => s.nexusCourseId === c.id);
      const description = c.description || (c.instructor ? `Taught by ${c.instructor}.` : null);
      if (row) {
        await tx.update(schema.subjects).set({ name, term: c.term, archived: false, description: row.description ?? description, updatedAt: new Date().toISOString() }).where(and(eq(schema.subjects.id, row.id), eq(schema.subjects.userId, userId)));
      } else {
        await tx.insert(schema.subjects).values({ userId, nexusCourseId: c.id, term: c.term, name, color: PALETTE[i % PALETTE.length], icon: iconFor(name), priority: "P2", targetHoursPerWeek: 2, description, order: order++ }).onConflictDoNothing();
      }
    }
    // courses from a finished term: archive when nothing is open, otherwise keep visible at the lowest priority
    const currentIds = new Set(currentCourses.map((c) => c.id));
    for (const s of existing.filter((s) => s.nexusCourseId && !currentIds.has(s.nexusCourseId) && !s.archived)) {
      const open = await tx
        .select({ id: schema.tasks.id })
        .from(schema.tasks)
        .where(and(eq(schema.tasks.userId, userId), eq(schema.tasks.subjectId, s.id), or(eq(schema.tasks.status, "NOT_STARTED"), eq(schema.tasks.status, "IN_PROGRESS"))))
        .limit(1);
      await tx
        .update(schema.subjects)
        .set(open.length ? { priority: "P3", updatedAt: new Date().toISOString() } : { archived: true, updatedAt: new Date().toISOString() })
        .where(and(eq(schema.subjects.id, s.id), eq(schema.subjects.userId, userId)));
    }
    const subjects = await tx.select().from(schema.subjects).where(eq(schema.subjects.userId, userId));
    const subjectForCourseTitle = (title: string | null) => {
      if (!title) return null;
      const course = allCourses.find((c) => c.title.toLowerCase() === title.toLowerCase());
      return course ? (subjects.find((s) => s.nexusCourseId === course.id) ?? null) : null;
    };

    // ── 2. calendar: replace upcoming Mesa-sourced events with the fresh schedule
    const nowIST = istNow();
    const fresh = events
      .filter((e) => !e.cancelled && !/term break|holiday/i.test(e.title) && e.type !== "holiday" && e.end.slice(0, 16) > nowIST)
      .map((e) => ({
        userId,
        date: istDate(e.start),
        title: e.title,
        startTime: istTime(e.start),
        endTime: istTime(e.end),
        eventType: e.type === "exam" ? "OTHER" : "CLASS",
        location: e.room ?? null,
        source: "MESA",
        confirmed: true,
      }));
    await tx.delete(schema.calendarEvents).where(and(eq(schema.calendarEvents.userId, userId), eq(schema.calendarEvents.source, "MESA")));
    if (fresh.length) await tx.insert(schema.calendarEvents).values(fresh);

    // ── 3. assignments -> tasks (only ones that can still be acted on, for this term or with no course)
    const graded = new Set((grades.assignmentMarks ?? []).map((g) => g.assignmentId));
    const marked = await tx.select().from(schema.tasks).where(and(eq(schema.tasks.userId, userId), like(schema.tasks.description, "mesa:%")));
    const byMarker = new Map(marked.map((t) => [t.description, t]));
    const unsubmitted: MesaSnapshot["unsubmitted"] = [];
    const toInsert: (typeof schema.tasks.$inferInsert)[] = [];
    const toClose: string[] = [];
    const toDrop: string[] = [];
    for (const a of assignments.assignments ?? []) {
      const marker = `mesa:${a.id}`;
      const local = byMarker.get(marker);
      if (a.submissionStatus === "submitted") {
        if (local && local.status !== "COMPLETED") toClose.push(local.id);
        continue;
      }
      unsubmitted.push({ title: a.title, course: a.course, dueAt: a.dueAt, allowLate: !!a.allowLate, cutoffAt: a.cutoffAt });
      const subject = subjectForCourseTitle(a.course);
      const thisTerm = !a.course || !!subject;
      // Still worth planning for: not due yet, or late work is accepted and either the cut-off is ahead or, when
      // Nexus gives no cut-off, the due date was within the last few days. After that the day has gone.
      const due = a.dueAt ? new Date(a.dueAt).getTime() : null;
      const lateOpen = !!a.allowLate && (a.cutoffAt ? new Date(a.cutoffAt) > now : due !== null && now.getTime() - due < LATE_GRACE_MS);
      const deadlineOpen = due === null || due > now.getTime() || lateOpen;
      if (local && !deadlineOpen && local.status === "NOT_STARTED" && local.source === "MESA") toDrop.push(local.id);
      if (!thisTerm || !deadlineOpen || graded.has(a.id) || local) continue;
      const days = a.dueAt ? Math.ceil((new Date(a.dueAt).getTime() - now.getTime()) / 86400e3) : null;
      toInsert.push({
        userId,
        subjectId: subject?.id ?? null,
        title: a.title,
        description: marker,
        taskType: /presentation|project|assessment|assignment/i.test(a.title) ? "DEEP_WORK" : "PRACTICE",
        priority: days == null ? "P2" : days <= 1 ? "P0" : days <= 3 ? "P1" : "P2",
        estimatedMinutes: 60,
        deadline: a.dueAt ? istDate(a.dueAt) : null,
        source: "MESA",
      });
    }
    if (toInsert.length) await tx.insert(schema.tasks).values(toInsert);
    if (toDrop.length) await tx.delete(schema.tasks).where(and(eq(schema.tasks.userId, userId), inArray(schema.tasks.id, toDrop)));
    if (toClose.length) await tx.update(schema.tasks).set({ status: "COMPLETED", updatedAt: new Date().toISOString() }).where(and(eq(schema.tasks.userId, userId), inArray(schema.tasks.id, toClose)));


    return { term, subjects, fresh, toInsert, toClose, unsubmitted };
  });

  const { subjects, fresh, toInsert, toClose, unsubmitted } = out;

  // ── 4. deadlines and exams stated only in announcement text: each announcement is read once, then remembered
  const [prevRow] = await db.select({ data: schema.nexusSnapshots.data }).from(schema.nexusSnapshots).where(eq(schema.nexusSnapshots.userId, userId)).limit(1);
  const prevFacts = (prevRow?.data as MesaSnapshot | undefined)?.announcementFacts ?? {};
  const liveIds = new Set((ann.announcements ?? []).map((a) => a.id));
  const announcementFacts: Record<string, AnnouncementFact[]> = Object.fromEntries(Object.entries(prevFacts).filter(([id]) => liveIds.has(id)));
  const unread = (ann.announcements ?? [])
    .filter((a) => !(a.id in announcementFacts) && a.body)
    .map((a) => ({ id: a.id, title: decode(a.title), body: decode(String(a.body)), course: a.course ? cleanCourseTitle(a.course) : null, postedAt: a.postedAt }));
  if (unread.length) {
    const read = await readAnnouncementFacts(unread);
    if (read) Object.assign(announcementFacts, read);
  }

  // ── 5. snapshot + profile facts
  const snapshot: MesaSnapshot = {
    syncedAt: now.toISOString(),
    profile: me ? { name: me.name, enrollmentNo: me.enrollmentNo, program: me.program, batch: me.batch } : null,
    currentTerm: term,
    courses: allCourses.map((c) => ({ id: c.id, title: c.title, term: c.term, instructor: c.instructor, instructorLinkedIn: c.instructorLinkedIn, startDate: c.startDate ?? null, endDate: c.endDate ?? null })),
    attendance: attendance.courses ?? [],
    grades: (grades.assignmentMarks ?? []).map((g) => ({ assignment: g.assignment, course: g.course, marks: Number(g.marks), maxMarks: g.maxMarks == null ? null : Number(g.maxMarks), feedback: g.feedback })),
    announcements: (ann.announcements ?? []).map((a) => ({ id: a.id, title: a.title, postedAt: a.postedAt })),
    unsubmitted,
    notifications,
    unreadNotifications,
    announcementFacts,
  };
  await setSnapshot(userId, snapshot);
  await db
    .update(schema.users)
    .set({ currentTerm: term, program: me?.program ?? null, batch: me?.batch ?? null, lastSyncAt: snapshot.syncedAt, updatedAt: new Date().toISOString() })
    .where(eq(schema.users.id, userId));
  await markTokenResult(userId, null);

  return { term, subjects: subjects.filter((s) => !s.archived).length, eventsAdded: fresh.length, tasksAdded: toInsert.length, tasksClosed: toClose.length, unsubmitted: unsubmitted.length };
}

