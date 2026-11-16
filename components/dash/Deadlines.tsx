import Link from "next/link";
import { ArrowUpRight, Bell, CalendarClock, CircleCheck, GraduationCap } from "lucide-react";
import clsx from "clsx";
import { Card } from "../ui";
import type { Deadline } from "@/lib/deadlines";
import { istDate, istTime, formatHHMMForDisplay, todayISO, addDaysISO, weekdayLabel } from "@/lib/time";

function left(iso: string, d?: Deadline): { text: string; tone: "danger" | "warning" | "calm" } {
  if (d?.noTime) {
    // only a date is known: count whole days, never minutes
    const days = Math.round((Date.parse(`${istDate(iso)}T00:00:00+05:30`) - Date.parse(`${todayISO()}T00:00:00+05:30`)) / 86400e3);
    const text = days <= 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days left`;
    return { text, tone: days <= 1 ? "danger" : days <= 3 ? "warning" : "calm" };
  }
  const mins = Math.round((Date.parse(iso) - Date.now()) / 60000);
  if (mins < 0) return { text: "Late, still accepted", tone: "danger" };
  if (mins < 60) return { text: `${Math.max(1, mins)} min left`, tone: "danger" };
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return { text: `${hrs}h left`, tone: "danger" };
  // count calendar days in India, so "due tomorrow night" never reads "2 days left"
  const days = Math.max(1, Math.round((Date.parse(`${istDate(iso)}T00:00:00+05:30`) - Date.parse(`${todayISO()}T00:00:00+05:30`)) / 86400e3));
  return { text: `${days} day${days === 1 ? "" : "s"} left`, tone: hrs < 72 ? "warning" : "calm" };
}

function when(iso: string, noTime = false): string {
  const d = istDate(iso);
  const today = todayISO();
  const day = d === today ? "Today" : d === addDaysISO(today, 1) ? "Tomorrow" : d <= addDaysISO(today, 6) ? weekdayLabel(d) : new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return noTime ? day : `${day}, ${formatHHMMForDisplay(istTime(iso))}`;
}

/** Home shows only what is due soon. Everything else lives behind the bell. */
export function Deadlines({ items, unread }: { items: Deadline[]; unread: number }) {
  return (
    <section aria-labelledby="dl-h">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="dl-h" className="section-title flex items-center gap-2 text-h1">
          <CalendarClock size={20} aria-hidden /> Deadlines and exams
          {items.length > 0 && <span className="rounded-full bg-sunken px-2 py-0.5 text-caption font-bold text-fg-2">{items.length}</span>}
        </h2>
        <Link href="/notifications" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-small font-semibold text-accent hover:bg-sunken/60">
          <Bell size={15} aria-hidden /> All notifications
          {unread > 0 && <span className="rounded-full bg-blush px-1.5 text-caption font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
        </Link>
      </div>
      {items.length === 0 ? (
        <Card variant="flat" padding="sm" className="flex items-center gap-2.5 !rounded-[var(--radius-tile)] text-small text-fg-2">
          <CircleCheck size={16} className="text-accent" aria-hidden /> Nothing due in the next 7 days, and no exams in the next 2 weeks.
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden !rounded-[var(--radius-tile)]">
          <ul className="divide-y divide-border">
            {items.slice(0, 6).map((d) => {
              const l = left(d.dueAt, d);
              const Icon = d.kind === "exam" ? GraduationCap : CalendarClock;
              return (
                <li key={d.id}>
                  <Link href={d.href} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunken/60">
                    <span className={clsx("flex size-9 shrink-0 items-center justify-center rounded-full", l.tone === "danger" ? "bg-danger/10 text-danger" : l.tone === "warning" ? "bg-warning/10 text-warning" : "bg-accent-soft text-accent")}>
                      <Icon size={16} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-small font-semibold">{d.title}</span>
                      <span className="block truncate text-caption text-fg-3">{[d.course, d.kind === "exam" ? `Exam ${when(d.dueAt, d.noTime)}` : d.late ? "Due date passed" : `Due ${when(d.dueAt, d.noTime)}`, d.source === "announcement" ? "From an announcement" : null].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className={clsx("shrink-0 rounded-full px-2.5 py-1 text-caption font-bold", l.tone === "danger" ? "bg-danger/10 text-danger" : l.tone === "warning" ? "bg-warning/10 text-warning" : "bg-sunken text-fg-2")}>{l.text}</span>
                    <ArrowUpRight size={14} className="shrink-0 text-fg-3 transition-transform group-hover:rotate-45" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
          {items.length > 6 && <p className="border-t border-border px-4 py-2.5 text-caption text-fg-3">+{items.length - 6} more coming up</p>}
        </Card>
      )}
    </section>
  );
}
