import { and, eq, isNotNull, isNull, like, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { getUserToken, markTokenResult } from "../nexus-token";
import { mesaCall, NexusAuthError, type MesaCourses } from "../mesa";
import { parseVideoId } from "./transcript";

interface CourseContent {
  courses: {
    courseId: string;
    course: string;
    topics: { title?: string; items: { type: string; id: string; title: string; kind: string | null; category?: string | null; link: string | null; fileName?: string | null; date: string | null }[] }[];
  }[];
}

/**
 * Looks in a student's own Nexus courses for class recordings and queues any new ones. It only ever reads the
 * courses this student is enrolled in this term, with this student's own token.
 */
export async function discoverForUser(userId: string, skipCourses: Set<string> = new Set()) {
  const subs = await db
    .select({ courseId: schema.subjects.nexusCourseId, term: schema.subjects.term })
    .from(schema.subjects)
    .where(and(eq(schema.subjects.userId, userId), isNotNull(schema.subjects.nexusCourseId), eq(schema.subjects.archived, false)));
  const wanted = subs.filter((s) => s.courseId && !skipCourses.has(s.courseId));
  if (!wanted.length) return { courses: 0, recordings: 0, queued: 0 };

  const token = await getUserToken(userId);
  let all: MesaCourses["courses"];
  try {
    all = (await mesaCall<MesaCourses>(token, "list_courses")).courses;
  } catch (e) {
    if (e instanceof NexusAuthError) await markTokenResult(userId, "Nexus did not accept the saved token");
    throw e;
  }
  const info = new Map(all.map((c) => [c.id, c]));

  let recordings = 0;
  let queued = 0;
  const queue = [...wanted];
  const worker = async () => {
    for (let s = queue.shift(); s; s = queue.shift()) {
      const course = info.get(s.courseId!);
      if (!course) continue;
      let content: CourseContent;
      try {
        content = await mesaCall<CourseContent>(token, "get_course_content", { courseId: s.courseId });
      } catch {
        continue;
      }
      skipCourses.add(s.courseId!);
      for (const c of content.courses ?? []) {
        for (const topic of c.topics ?? []) {
          for (const item of topic.items ?? []) {
            if (item.type !== "recording" || item.kind !== "youtube" || !item.link || !parseVideoId(item.link)) continue;
            recordings++;
            // a class first written from in-class notes (no recording yet) takes over the recording when it appears,
            // so the same session never gets two notes
            await db
              .update(schema.classNotes)
              .set({ recordingId: item.id, youtubeUrl: item.link })
              .where(and(eq(schema.classNotes.courseId, s.courseId!), eq(schema.classNotes.sessionTitle, item.title), like(schema.classNotes.recordingId, "notes:%")));
            const res = await db
              .insert(schema.classNotes)
              .values({ recordingId: item.id, courseId: s.courseId!, courseTitle: course.title, term: course.term, instructor: course.instructor, sessionTitle: item.title, sessionDate: item.date, youtubeUrl: item.link })
              .onConflictDoUpdate({
                target: schema.classNotes.recordingId,
                set: {
                  courseTitle: course.title,
                  instructor: course.instructor,
                  sessionTitle: item.title,
                  sessionDate: item.date,
                  // a replaced video starts again; otherwise the status is left alone
                  status: sql`case when ${schema.classNotes.youtubeUrl} <> excluded.youtube_url then 'PENDING' else ${schema.classNotes.status} end`,
                  transcript: sql`case when ${schema.classNotes.youtubeUrl} <> excluded.youtube_url then null else ${schema.classNotes.transcript} end`,
                  youtubeUrl: item.link,
                  updatedAt: new Date().toISOString(),
                },
              })
              .returning({ created: sql<boolean>`(xmax = 0)` });
            if (res[0]?.created) queued++;
          }
        }
      }
      await saveResources(token, s.courseId!, content).catch(() => {});
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return { courses: wanted.length, recordings, queued };
}

/**
 * The course's Resources section on Nexus, as text the note writer can use: the outline and any text notes in full,
 * and the names of the files (Nexus does not hand out the files themselves). Fetched once per course, and again
 * only when a class in it still has none.
 */
async function saveResources(token: string, courseId: string, content: CourseContent) {
  const [missing] = await db.select({ id: schema.classNotes.id }).from(schema.classNotes).where(and(eq(schema.classNotes.courseId, courseId), isNull(schema.classNotes.resourcesText))).limit(1);
  if (!missing) return;
  const items = (content.courses ?? []).flatMap((c) => c.topics ?? []).flatMap((t) => (t.items ?? []).map((i) => ({ ...i, topic: t.title ?? "" })));
  const materials = items.filter((i) => i.type === "material");
  const parts: string[] = [];
  for (const m of materials.filter((i) => i.kind === "text").slice(0, 5)) {
    try {
      const got = await mesaCall<{ text?: string | null }>(token, "get_material", { materialId: m.id });
      const text = (got.text ?? "").replace(/\s+\n/g, "\n").trim();
      if (text) parts.push(`## ${m.title}\n${text.slice(0, 5000)}`);
    } catch {
      // one unreadable note is not worth failing for
    }
  }
  const files = materials.filter((i) => i.kind !== "text").map((i) => `- ${i.title}${i.fileName ? ` (${i.fileName})` : ""}${i.link ? ` ${i.link}` : ""}`);
  if (files.length) parts.push(`## Files and links listed for this course\n${files.slice(0, 40).join("\n")}`);
  const text = parts.join("\n\n").slice(0, 14_000) || "(nothing listed)";
  await db.update(schema.classNotes).set({ resourcesText: text }).where(eq(schema.classNotes.courseId, courseId));
}

/** For the daily job: one pass over every connected student, reading each course once. */
export async function discoverAll(budgetMs: number) {
  const t0 = Date.now();
  const users = await db.select({ userId: schema.nexusCredentials.userId }).from(schema.nexusCredentials);
  const seen = new Set<string>();
  const total = { students: 0, courses: 0, recordings: 0, queued: 0, errors: 0 };
  for (const u of users) {
    if (Date.now() - t0 > budgetMs) break;
    try {
      const r = await discoverForUser(u.userId, seen);
      total.students++;
      total.courses += r.courses;
      total.recordings += r.recordings;
      total.queued += r.queued;
    } catch {
      total.errors++;
    }
  }
  return total;
}
