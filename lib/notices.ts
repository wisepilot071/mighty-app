import { cache } from "react";
import { and, desc, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, schema } from "./db";
import type { User } from "./auth";
import { getSnapshot } from "./snapshot";
import type { Notice } from "@/components/dash/Notifications";

/**
 * What is new for one student, newest first: Nexus notifications (as of the last sync), class notes that became
 * ready in the last three days for their own courses, and study invites waiting for an answer.
 */
// The layout (bell count) and the page both need this; it is worked out once per page.
export const homeNotices = cache(async (user: User): Promise<{ items: Notice[]; unread: number; syncedAt: string | null }> => {
  const other = alias(schema.users, "other");
  // the three independent reads go out together
  const [snap, mine, invites] = await Promise.all([
    getSnapshot(user.id),
    db
      .select({ courseId: schema.subjects.nexusCourseId })
      .from(schema.subjects)
      .where(and(eq(schema.subjects.userId, user.id), eq(schema.subjects.archived, false), isNotNull(schema.subjects.nexusCourseId))),
    db
      .select({ id: schema.studyBuddies.id, name: other.name, at: schema.studyBuddies.createdAt })
      .from(schema.studyBuddies)
      .innerJoin(other, eq(other.id, schema.studyBuddies.requesterId))
      .where(and(eq(schema.studyBuddies.addresseeId, user.id), eq(schema.studyBuddies.status, "PENDING"))),
  ]);
  // anything that arrived after the student last opened their notifications counts as new
  const seen = user.notificationsSeenAt ? Date.parse(user.notificationsSeenAt) : 0;
  const fresh = (at: string) => (Date.parse(at) || 0) > seen;
  const items: Notice[] = (snap?.notifications ?? []).map((n) => ({ id: `nx-${n.id}`, kind: "nexus" as const, title: n.title, body: n.body, at: n.createdAt, unread: !n.read && fresh(n.createdAt) }));

  const courseIds = mine.map((m) => m.courseId!).filter(Boolean);
  if (courseIds.length) {
    const since = new Date(Date.now() - 3 * 86400e3).toISOString();
    const ready = await db
      .select({ id: schema.classNotes.id, courseId: schema.classNotes.courseId, course: schema.classNotes.courseTitle, session: schema.classNotes.sessionTitle, at: schema.classNotes.generatedAt })
      .from(schema.classNotes)
      .where(and(inArray(schema.classNotes.courseId, courseIds), eq(schema.classNotes.status, "READY"), gte(schema.classNotes.generatedAt, since)))
      .orderBy(desc(schema.classNotes.generatedAt))
      .limit(8);
    for (const n of ready) items.push({ id: `nt-${n.id}`, kind: "notes", title: `Class notes are ready: ${n.course.replace(/\s+with\s+.+$/i, "")}, ${n.session}`, at: n.at ?? since, unread: fresh(n.at ?? since), href: `/notes/${n.courseId}/${n.id}` });
  }
  for (const i of invites) items.push({ id: `iv-${i.id}`, kind: "invite", title: `${i.name} invited you to study together`, at: i.at, unread: true, href: "/together" });

  items.sort((a, b) => b.at.localeCompare(a.at));
  const unread = items.filter((i) => i.unread).length;
  return { items, unread, syncedAt: snap?.syncedAt ?? null };
});
