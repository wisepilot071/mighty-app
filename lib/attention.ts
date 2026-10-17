import { and, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { kvGet } from "./kv";
import type { MesaSnapshot } from "./mesa";
import { getRevisionDueCount, getUnconfirmedEvents } from "./data";
import { todayISO } from "./time";

export interface AttentionItem {
  id: string;
  tone: "danger" | "warning" | "info";
  title: string;
  detail?: string;
  href: string;
  cta: string;
}

/** Things that need a decision or action soon — built only from real data. */
export async function getAttention(userId: string): Promise<AttentionItem[]> {
  const items: AttentionItem[] = [];
  const now = Date.now();

  const snap = kvGet<MesaSnapshot>("mesa_snapshot");
  for (const u of snap?.unsubmitted ?? []) {
    if (!u.dueAt) continue;
    const hrs = (new Date(u.dueAt).getTime() - now) / 3600e3;
    if (hrs <= 0 || hrs > 48) continue;
    items.push({
      id: `due:${u.title}`,
      tone: hrs <= 6 ? "danger" : "warning",
      title: u.title,
      detail: `Not submitted · due in ${hrs < 1 ? `${Math.max(1, Math.round(hrs * 60))} min` : hrs < 48 ? `${Math.round(hrs)}h` : `${Math.round(hrs / 24)}d`}${u.course ? ` · ${u.course}` : ""}`,
      href: "/insights",
      cta: "See details",
    });
  }

  const revisionDue = await getRevisionDueCount(userId, todayISO());
  if (revisionDue > 0) {
    items.push({
      id: "revision",
      tone: "info",
      title: `${revisionDue} topic${revisionDue === 1 ? "" : "s"} due for revision`,
      detail: "Short recall now beats a long re-read later.",
      href: "/memory",
      cta: "Review",
    });
  }

  const unconfirmed = await getUnconfirmedEvents(userId);
  if (unconfirmed.length > 0) {
    items.push({
      id: "calendar",
      tone: "warning",
      title: `${unconfirmed.length} calendar event${unconfirmed.length === 1 ? "" : "s"} to confirm`,
      detail: "They won't affect your plan until you confirm them.",
      href: "/calendar",
      cta: "Review",
    });
  }

  const overdue = db
    .select()
    .from(schema.tasks)
    .where(and(eq(schema.tasks.userId, userId), eq(schema.tasks.status, "NOT_STARTED")))
    .all()
    .filter((t) => t.deadline && t.deadline < todayISO());
  if (overdue.length > 0) {
    items.push({
      id: "overdue",
      tone: "danger",
      title: `${overdue.length} overdue task${overdue.length === 1 ? "" : "s"}`,
      detail: overdue.slice(0, 2).map((t) => t.title).join(" · "),
      href: "/tasks",
      cta: "Open tasks",
    });
  }

  const rank = { danger: 0, warning: 1, info: 2 };
  return items.sort((a, b) => rank[a.tone] - rank[b.tone]);
}
