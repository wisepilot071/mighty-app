"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, ExternalLink, RefreshCw, Sparkles, TrendingUp } from "lucide-react";
import clsx from "clsx";
import { Button, EmptyState, PageHeader, SectionHeader, tileTone } from "./ui";
import { useToast } from "./Toast";
import { Mascot } from "./dash/Mascot";
import { celebrate } from "./dash/fx";
import { formatDateTimeShort, formatHHMMForDisplay, formatMinutes, formatRelativeDate, toMinutes } from "@/lib/time";
import type { DayGap, Lacking, PracticeSlot, MentorSuggestion, Strength } from "@/lib/insights";

interface Props {
  gaps: DayGap[];
  lacking: Lacking[];
  practice: PracticeSlot[];
  mentors: { people: MentorSuggestion[]; events: { title: string; postedAt: string }[] };
  strengths: Strength[];
  syncedAt: string | null;
}

const SEVERITY = {
  // kind words on purpose: these are areas to improve, never a verdict on the student
  critical: { tile: "tile-pink", label: "Needs improvement soon", dot: "bg-[#e5484d]" },
  high: { tile: "tile-yellow", label: "Needs improvement", dot: "bg-[#f5a524]" },
  medium: { tile: "tile-mint", label: "Room to grow", dot: "bg-[#12a594]" },
} as const;

const DAY_START = 9 * 60;
const DAY_SPAN = 14 * 60; // 09:00 → 23:00

function DayTrack({ day }: { day: DayGap }) {
  const pos = (hhmm: string) => `${Math.max(0, Math.min(100, ((toMinutes(hhmm) - DAY_START) / DAY_SPAN) * 100))}%`;
  const width = (a: string, b: string) => `${Math.max(0, ((toMinutes(b) - Math.max(toMinutes(a), DAY_START)) / DAY_SPAN) * 100)}%`;
  return (
    <div className="relative h-3 w-full overflow-hidden rounded-full bg-sunken" role="img" aria-label={`${formatMinutes(day.freeMinutes)} free, ${day.events.length} commitment${day.events.length === 1 ? "" : "s"}`}>
      {day.blocks.map((b, i) => <span key={i} className="absolute inset-y-0 rounded-full bg-gradient-to-r from-[#4fd8a8] to-[#9be8c8]" style={{ left: pos(b.start), width: width(b.start, b.end) }} />)}
      {day.events.map((e, i) => <span key={i} className="absolute inset-y-0 rounded-full bg-gradient-to-r from-[var(--hero-from)] to-[var(--hero-to)]" style={{ left: pos(e.start), width: width(e.start, e.end) }} />)}
    </div>
  );
}

export function InsightsClient({ gaps, lacking, practice, mentors, strengths, syncedAt }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState<"sync" | "apply" | null>(null);
  const [showAll, setShowAll] = useState(false);

  async function run(kind: "sync" | "apply", origin?: HTMLElement) {
    setBusy(kind);
    try {
      const res = await fetch(kind === "sync" ? "/api/mesa/sync" : "/api/insights/apply", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (kind === "sync") toast.success("Synced with Mesa", `${data.eventsAdded} upcoming events · ${data.unsubmitted} unsubmitted items.`);
      else {
        if (data.added) celebrate(origin, { count: 24, emoji: ["💪", "⭐", "🔥"] });
        toast.success(data.added ? `Added ${data.added} practice session${data.added === 1 ? "" : "s"} to your plan` : "Already in your plan", data.added ? "They'll appear on those days." : undefined);
      }
      startTransition(() => router.refresh());
    } catch {
      toast.error(kind === "sync" ? "Couldn't reach Mesa" : "Couldn't add the sessions", kind === "sync" ? "Your last synced data is still shown. Try again shortly." : "Nothing was changed. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const byDay = new Map<string, PracticeSlot[]>();
  practice.forEach((p) => byDay.set(p.date, [...(byDay.get(p.date) ?? []), p]));
  const shownLacking = showAll ? lacking : lacking.slice(0, 3);
  const top = lacking[0];
  const totalFree = gaps.reduce((s, d) => s + d.freeMinutes, 0);

  const lines = [
    strengths.length ? `You're doing well in ${strengths[0].area}. Keep that rhythm going!` : "Every subject can grow with a few steady hours.",
    top ? `Most room to grow: ${top.area}. A little time here goes a long way.` : "Everything looks healthy. Time to stretch for extra credit!",
    `You have ${formatMinutes(totalFree)} free this week. I found ${practice.length} spots for practice.`,
    "Practice beats re-reading. I picked exercises, not chapters.",
  ];

  return (
    <div className="space-y-10">
      <PageHeader
        title="Growth"
        emoji="🌱"
        description={syncedAt ? `Mesa data from ${formatDateTimeShort(syncedAt)}` : "Not synced with Mesa yet"}
        actions={
          <Button variant="secondary" onClick={() => run("sync")} loading={busy === "sync"}>
            {busy !== "sync" && <RefreshCw size={14} aria-hidden />}
            {busy === "sync" ? "Syncing…" : "Sync Mesa"}
          </Button>
        }
      />
      <Mascot lines={lines} />

      {strengths.length > 0 && (
        <section>
          <SectionHeader title="Going well" description="Your strengths this term, from your marks and attendance." />
          <ul className="flex flex-wrap gap-2">
            {strengths.map((s) => (
              <li key={s.area} className="lift-soft flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--success)_30%,var(--border))] bg-[color-mix(in_srgb,var(--success)_10%,var(--surface))] py-1.5 pl-2 pr-3.5">
                <span aria-hidden className="flex size-6 items-center justify-center rounded-full bg-[var(--success)] text-white"><Sparkles size={13} /></span>
                <span className="text-small font-semibold">{s.area}</span>
                <span className="text-caption text-fg-3">{s.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <SectionHeader title="Where you can improve" description="Small, steady steps here lift your marks the most. Based on your marks, attendance and deadlines." />
        {lacking.length === 0 ? (
          <EmptyState icon={TrendingUp} title="All looking healthy" description={syncedAt ? "Marks, attendance and deadlines all look good." : "Sync with Mesa to see where you can grow."} action={!syncedAt ? <Button onClick={() => run("sync")} loading={busy === "sync"}>Sync Mesa</Button> : undefined} />
        ) : (
          <>
            <ul className="grid gap-4 md:grid-cols-2">
              {shownLacking.map((l, i) => {
                const s = SEVERITY[l.severity];
                return (
                  <li key={i} className={clsx("tile animate-tile p-5", s.tile, i === 0 && shownLacking.length % 2 === 1 && l.evidence.length > 1 && "md:col-span-2")} style={{ ["--d" as string]: `${i * 90}ms` }}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-h2">{l.area}</p>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-0.5 text-caption font-medium text-[#1a2230]"><span className={clsx("size-2 rounded-full", s.dot)} aria-hidden />{s.label}</span>
                    </div>
                    <p className="mt-1 text-small text-[var(--tile-fg-2)]">{l.reason}</p>
                    {l.evidence.length > 0 && (
                      <ul className="mt-3 space-y-1.5 rounded-2xl bg-white/55 p-3 text-caption text-[#1a2230]">
                        {l.evidence.map((e, j) => <li key={j} className="flex gap-2"><span aria-hidden className="mt-1.5 size-1 shrink-0 rounded-full bg-[#1a2230]/50" />{e}</li>)}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
            {lacking.length > 3 && (
              <Button variant="ghost" className="mt-2" onClick={() => setShowAll((v) => !v)}>
                {showAll ? "Show fewer" : `Show ${lacking.length - 3} more`}
              </Button>
            )}
          </>
        )}
      </section>

      <section>
        <SectionHeader
          title="Practice for your free time"
          description="Specific exercises placed in the gaps below, never after 10:30 pm."
          action={practice.length > 0 && <Button size="sm" onClick={(e) => run("apply", e.currentTarget)} loading={busy === "apply"}>{busy !== "apply" && <CalendarPlus size={14} aria-hidden />}Add to my plan</Button>}
        />
        {practice.length === 0 ? (
          <EmptyState icon={CalendarPlus} title="No practice to suggest yet" description="Sync with Mesa so suggestions match the areas you can improve." />
        ) : (
          <div className="space-y-6">
            {[...byDay.entries()].map(([date, slots]) => (
              <div key={date}>
                <h3 className="mb-2 text-h3">{formatRelativeDate(date)}</h3>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {slots.map((s, i) => (
                    <li key={i} className={clsx("tile animate-tile p-4", `tile-${tileTone(i + date.length)}`)} style={{ ["--d" as string]: `${i * 80}ms` }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-white/80 px-2.5 py-1 text-caption font-medium text-[#1a2230]">{formatHHMMForDisplay(s.start)} · {s.minutes} min</span>
                        <span className="text-caption font-semibold text-[var(--tile-fg-2)]">{s.area}</span>
                      </div>
                      <p className="mt-3 text-h3 leading-snug">{s.skill}</p>
                      <p className="mt-1 text-small text-[var(--tile-fg-2)]">{s.activity}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionHeader title="Your week" description="Green is free time, coral is committed." />
        <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius-tile)] border border-border bg-surface shadow-1">
          {gaps.map((d) => (
            <li key={d.date} className="px-5 py-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-small font-medium">{formatRelativeDate(d.date)}</p>
                <p className="text-meta text-fg-2">{formatMinutes(d.freeMinutes)} free</p>
              </div>
              <div className="mt-2"><DayTrack day={d} /></div>
              {d.events.length > 0 && <p className="mt-2 text-caption text-fg-3">{d.events.map((e) => `${e.title} ${formatHHMMForDisplay(e.start)}–${formatHHMMForDisplay(e.end)}`).join(" · ")}</p>}
            </li>
          ))}
        </ul>
        <p className="mt-1.5 flex justify-between text-meta text-fg-3"><span>9 AM</span><span>11 PM</span></p>
      </section>

      <section>
        <SectionHeader title="Who to approach" description="Nexus doesn't share live mentor availability, so these are the instructors for the subjects with the most room to grow." />
        {mentors.people.length === 0 ? (
          <p className="text-small text-fg-3">Nothing to suggest yet.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {mentors.people.map((m, i) => (
              <li key={m.who} className={clsx("tile animate-tile p-5", `tile-${tileTone(i + 2)}`)} style={{ ["--d" as string]: `${i * 90}ms` }}>
                <div className="flex items-center gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/85 text-h3 text-[#1a2230]" aria-hidden>{m.who.replace(/^(Prof\.?|Dr\.?)\s+/i, "").charAt(0)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-h3">{m.who}</p>
                    <p className="truncate text-caption text-[var(--tile-fg-2)]">{m.course}</p>
                  </div>
                  {m.linkedin && (
                    <a href={m.linkedin} target="_blank" rel="noreferrer" aria-label={`${m.who} on LinkedIn (opens in a new tab)`} title="Open LinkedIn" className="arrow-btn flex size-9 items-center justify-center rounded-full bg-white/85 text-[#1a2230]">
                      <ExternalLink size={14} aria-hidden />
                    </a>
                  )}
                </div>
                <p className="mt-3 text-small text-[var(--tile-fg-2)]">{m.why}</p>
              </li>
            ))}
          </ul>
        )}
        {mentors.events.length > 0 && (
          <ul className="mt-3 space-y-1 text-caption text-fg-3">
            {mentors.events.map((e) => <li key={e.title}>Announced · {e.title} <span className="text-meta">({e.postedAt.slice(0, 10)})</span></li>)}
          </ul>
        )}
      </section>
    </div>
  );
}
