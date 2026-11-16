import type { Metadata } from "next";
import { and, asc, eq, gte, lte, or } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { buildWeek } from "@/lib/hourplan";
import { addDaysISO, formatRelativeDate, todayISO } from "@/lib/time";
import { HourPlanner } from "@/components/plan/HourPlanner";
import { friendsOnApp } from "@/lib/together";

export const metadata: Metadata = { title: "Plan" };
export const dynamic = "force-dynamic";

export default async function PlanPage() {
  const user = await requireUser();
  const today = todayISO();
  const [week, due, friends] = await Promise.all([
    buildWeek(user),
    db
      .select({ id: schema.tasks.id, title: schema.tasks.title, deadline: schema.tasks.deadline, subject: schema.subjects.name })
      .from(schema.tasks)
      .leftJoin(schema.subjects, eq(schema.tasks.subjectId, schema.subjects.id))
      .where(and(eq(schema.tasks.userId, user.id), or(eq(schema.tasks.status, "NOT_STARTED"), eq(schema.tasks.status, "IN_PROGRESS")), gte(schema.tasks.deadline, today), lte(schema.tasks.deadline, addDaysISO(today, 10))))
      .orderBy(asc(schema.tasks.deadline))
      .limit(8),
    friendsOnApp(user),
  ]);
  const dueSoon = due.map((t) => ({ id: t.id, title: t.title, subject: t.subject, due: formatRelativeDate(t.deadline!, today) }));
  // no key: after a save the page refreshes in place, so the picked day and open view stay where the student left them
  return <HourPlanner week={week} dueSoon={dueSoon} friends={friends} />;
}
