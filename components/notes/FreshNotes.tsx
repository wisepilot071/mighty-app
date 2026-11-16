import Link from "next/link";
import { ArrowUpRight, NotebookText, Sparkles } from "lucide-react";
import clsx from "clsx";
import type { RecentNote } from "@/lib/notes/access";
import { addDaysISO, todayISO } from "@/lib/time";

function when(date: string | null): string {
  if (!date) return "Recent class";
  const d = date.slice(0, 10);
  const today = todayISO();
  if (d === today) return "Today's class";
  if (d === addDaysISO(today, -1)) return "Yesterday's class";
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/**
 * The newest class notes, wherever the student is. Always wears the Notes colour (honey), so the main thing
 * StudyNest gives students is recognisable on Home too.
 */
export function FreshNotes({ notes, compact = false }: { notes: RecentNote[]; compact?: boolean }) {
  if (!notes.length) return null;
  const today = todayISO();
  const freshCount = notes.filter((n) => n.sessionDate?.slice(0, 10) === today || n.sessionDate?.slice(0, 10) === addDaysISO(today, -1)).length;
  return (
    <section data-tab="notes" aria-labelledby="fresh-h" className="rounded-[var(--radius-tile)] border border-[color-mix(in_srgb,var(--accent)_25%,var(--border))] bg-[color-mix(in_srgb,var(--accent-soft)_70%,var(--surface))] p-4 md:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="fresh-h" className="section-title flex items-center gap-2 text-h3">
          <Sparkles size={17} className="text-accent" aria-hidden /> Fresh from class
          {freshCount > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-caption font-bold text-on-accent">{freshCount} new</span>}
        </h2>
        {compact && (
          <Link href="/notes" className="inline-flex items-center gap-1 text-small font-semibold text-accent hover:underline">
            All notes <ArrowUpRight size={14} aria-hidden />
          </Link>
        )}
      </div>
      <ul className={clsx("grid gap-3", compact ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2")}>
        {notes.map((n, i) => (
          <li key={n.id}>
            <Link href={`/notes/${n.courseId}/${n.id}`} className="lift-soft group flex h-full flex-col gap-2 rounded-2xl border border-border bg-surface p-3.5">
              <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 text-caption font-semibold text-fg-2">
                  <span aria-hidden className={clsx("size-2.5 shrink-0 rounded-full", i === 0 && "fresh-dot")} style={{ background: n.color }} />
                  <span className="truncate">{n.course}</span>
                </span>
                <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[0.68rem] font-bold text-accent">{when(n.sessionDate)}</span>
              </span>
              <span className="line-clamp-2 text-small font-semibold leading-snug">{n.title ?? n.sessionTitle}</span>
              <span className="mt-auto flex items-center gap-1 text-caption font-semibold text-accent opacity-80 transition-opacity group-hover:opacity-100">
                <NotebookText size={13} aria-hidden /> Read the notes
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
