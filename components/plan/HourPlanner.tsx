"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpen, Check, Coffee, Pencil, Plus, Smartphone, Sparkles, Trash2, UserPlus, Users, Wand2, X } from "lucide-react";
import clsx from "clsx";
import type { DayPlan, HourSlot, WeekPlan } from "@/lib/hourplan";
import { formatHHMMForDisplay } from "@/lib/time";
import { Button, Card, PageHeader, SectionHeader, Segmented } from "../ui";
import { Mascot } from "../dash/Mascot";
import { celebrate } from "../dash/fx";
import { useToast } from "../Toast";

type Mode = "mine" | "suggested";

async function call(method: string, body: unknown) {
  const res = await fetch("/api/plan/hours", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Couldn't save that. Try again.");
  return data as { added?: number };
}

const hours = (n: number) => `${n} ${n === 1 ? "hour" : "hours"}`;
const shortDay = (d: DayPlan) => (d.isToday ? "Today" : d.weekday.slice(0, 3));
const dayNum = (iso: string) => Number(iso.slice(8, 10));

function Dot({ color }: { color: string | null }) {
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color ?? "var(--border-strong)" }} />;
}

/** The little form for writing one hour yourself. */
function Editor({ slot, pickable, onSave, onCancel, busy }: { slot: HourSlot; pickable: WeekPlan["pickable"]; onSave: (subjectId: string | null, note: string) => void; onCancel: () => void; busy: boolean }) {
  const [subjectId, setSubjectId] = useState(slot.mine?.subjectId ?? "");
  const [note, setNote] = useState(slot.mine?.note ?? "");
  return (
    <form
      className="flex flex-col gap-2 sm:flex-row sm:items-center"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(subjectId || null, note.trim());
      }}
    >
      <label className="sr-only" htmlFor={`subj-${slot.start}`}>Subject</label>
      <select id={`subj-${slot.start}`} value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="min-h-10 rounded-xl border border-border-strong bg-surface px-3 text-small sm:w-48">
        <option value="">No subject</option>
        {pickable.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
      <label className="sr-only" htmlFor={`note-${slot.start}`}>What will you do in this hour?</label>
      <input id={`note-${slot.start}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={240} autoFocus placeholder="What will you do in this hour?" className="min-h-10 min-w-0 flex-1 rounded-xl border border-border-strong bg-surface px-3 text-small" />
      <span className="flex gap-2">
        <Button type="submit" size="sm" loading={busy} disabled={!note.trim() && !subjectId}>Save</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </span>
    </form>
  );
}

export function HourPlanner({ week, dueSoon, friends = [] }: { week: WeekPlan; dueSoon: { id: string; title: string; subject: string | null; due: string }[]; friends?: string[] }) {
  const router = useRouter();
  const toast = useToast();
  const [date, setDate] = useState(week.days[0].date);
  const [mode, setMode] = useState<Mode>(week.totalPlanned > 0 ? "mine" : "suggested");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const day = week.days.find((d) => d.date === date) ?? week.days[0];

  async function run(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      setEditing(null);
      router.refresh();
    } catch (e) {
      toast.error("That didn't save", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(null);
    }
  }

  const freeLeft = day.slots.filter((s) => s.kind === "free" && !s.past && !s.mine).length;
  const untaken = day.slots.filter((s) => s.suggestion && !s.mine).length;
  const gone = day.slots.filter((s) => s.past && !s.mine && s.kind === "free").length;
  // the hours before the student's own study window start (one quiet line instead of a row per hour)
  const firstOn = day.slots.findIndex((s) => s.kind !== "off");
  // the student's own setting, not the first open hour (on class days that is just the first class)
  const offUntil = firstOn > 0 ? week.studyStart : null;
  const max = Math.max(1, ...week.subjects.map((s) => Math.max(s.suggestedHours, s.plannedHours)));

  const lines = [
    day.freeHours === 0 ? "No free hours left on this day. Pick another day above." : mode === "mine" ? "Tap a free hour and write what you'll do. Your plan, your rules." : `I filled ${hours(day.suggestedHours)} of your ${hours(day.freeHours)} free. The rest stays yours.`,
    "An hour with a name on it gets done far more often than a free one.",
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plan"
        emoji="🗓️"
        description="Your free hours, one by one. Write your own plan or take the suggestion, then see the week ahead."
        actions={<Link href="/settings#phone-calendar" className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-small font-semibold text-fg shadow-1 ring-1 ring-border hover:bg-sunken"><Smartphone size={15} aria-hidden /> Put it on my phone</Link>}
      />
      <Mascot lines={lines} />

      {/* day picker */}
      <div role="tablist" aria-label="Day" className="grid grid-cols-7 gap-1.5">
        {week.days.map((d) => (
          <button
            key={d.date}
            role="tab"
            aria-selected={d.date === date}
            onClick={() => {
              setDate(d.date);
              setEditing(null);
            }}
            className={clsx("flex min-h-16 flex-col items-center justify-center rounded-2xl border-2 px-1 py-1.5 transition-colors", d.date === date ? "border-accent bg-accent text-on-accent" : "border-border bg-surface hover:border-border-strong")}
          >
            <span className="text-caption font-semibold">{shortDay(d)}</span>
            <span className="text-h3 leading-tight tabular-nums">{dayNum(d.date)}</span>
            <span className={clsx("text-[0.65rem] leading-tight", d.date === date ? "text-on-accent/80" : "text-fg-3")}>{d.plannedHours > 0 ? `${d.plannedHours}h planned` : `${d.freeHours}h free`}</span>
          </button>
        ))}
      </div>

      {/* the two ways to plan */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Mode> label="How to plan" value={mode} onChange={(m) => { setMode(m); setEditing(null); }} options={[{ value: "mine", label: "My own plan" }, { value: "suggested", label: "✨ Suggested for me" }]} />
        <span className="flex flex-wrap items-center gap-2">
          {mode === "suggested" && untaken > 0 && (
            <Button
              size="sm"
              className="magic-gold font-bold"
              loading={busy === "all"}
              onClick={(e) => {
                celebrate(e.currentTarget, { count: 40, emoji: ["✨", "⭐", "🌟", "💫"] });
                void run("all", () => call("POST", { date }), "✨ Your plan is ready");
              }}
            >
              <Wand2 size={14} aria-hidden /> Make my plan
            </Button>
          )}
          {mode === "mine" && day.plannedHours > 0 && (
            <Button size="sm" variant="ghost" loading={busy === "clear"} onClick={() => run("clear", () => call("DELETE", { date }), "Day cleared")}>
              <Trash2 size={14} aria-hidden /> Clear this day
            </Button>
          )}
        </span>
      </div>
      <p className="-mt-3 text-small text-fg-2">
        {mode === "mine"
          ? `${day.isToday ? "Today" : day.weekday}: ${hours(day.plannedHours)} planned, ${hours(freeLeft)} still free.`
          : `${day.isToday ? "Today" : day.weekday}: ${hours(day.suggestedHours)} suggested out of ${hours(day.freeHours)} free. Built from your focus subjects, classes and deadlines this week.`}
      </p>

      {/* hour by hour */}
      <Card padding="none" className="overflow-hidden !rounded-[var(--radius-tile)]">
        <ol className="divide-y divide-border">
          {offUntil && (
            <li className="bg-sunken/50 px-4 py-2 text-caption text-fg-3">
              Your study hours start at {formatHHMMForDisplay(offUntil)}, so nothing is planned before that. <Link href="/settings" className="font-semibold text-accent hover:underline">Change my hours</Link>
            </li>
          )}
          {gone > 0 && (
            <li className="bg-sunken/50 px-4 py-2 text-caption text-fg-3">Earlier hours today have passed.</li>
          )}
          {day.slots.filter((s) => s.kind !== "off" && !(s.past && !s.mine && s.kind === "free")).map((s) => {
            const time = (
              <span className="w-[4.75rem] shrink-0 pt-0.5 text-caption font-semibold tabular-nums text-fg-2">
                {formatHHMMForDisplay(s.start)}
              </span>
            );
            if (s.kind !== "free") {
              return (
                <li key={s.start} className="flex items-start gap-3 bg-sunken/50 px-4 py-2.5">
                  {time}
                  <span className="flex min-w-0 items-center gap-2 text-small text-fg-2">
                    {s.kind === "class" ? <BookOpen size={14} className="shrink-0" aria-hidden /> : <Coffee size={14} className="shrink-0" aria-hidden />}
                    <span className="truncate">{s.label}</span>
                  </span>
                </li>
              );
            }
            const mine = s.mine;
            const locked = s.past && !mine;
            return (
              <li key={s.start} className={clsx("flex items-start gap-3 px-4 py-3", s.past && "opacity-60")}>
                {time}
                <div className="min-w-0 flex-1">
                  {editing === s.start ? (
                    <Editor slot={s} pickable={week.pickable} busy={busy === s.start} onCancel={() => setEditing(null)} onSave={(subjectId, note) => run(s.start, () => call("PUT", { date, start: s.start, subjectId, note }))} />
                  ) : mode === "mine" ? (
                    mine ? (
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={mine.done}
                          aria-label={mine.done ? "Mark as not done" : "Mark as done"}
                          onClick={() => run(s.start, () => call("PUT", { date, start: s.start, done: !mine.done }))}
                          className={clsx("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors", mine.done ? "border-leaf bg-leaf text-white" : "border-border-strong hover:border-leaf")}
                        >
                          {mine.done && <Check size={14} strokeWidth={3} aria-hidden />}
                        </button>
                        <div className="min-w-0 flex-1">
                          {mine.subject && (
                            <p className="flex items-center gap-1.5 text-caption font-semibold text-fg-2"><Dot color={mine.color} /> {mine.subject}{mine.source === "SUGGESTED" && <span className="font-normal text-fg-3">· suggested</span>}</p>
                          )}
                          <p className={clsx("text-small", mine.done && "text-fg-3 line-through")}>{mine.note || "Study time"}</p>
                        </div>
                        <span className="flex shrink-0 gap-1">
                          <button type="button" aria-label="Change this hour" onClick={() => setEditing(s.start)} className="flex size-9 items-center justify-center rounded-full text-fg-3 hover:bg-sunken hover:text-fg"><Pencil size={14} aria-hidden /></button>
                          <button type="button" aria-label="Clear this hour" onClick={() => run(s.start, () => call("PUT", { date, start: s.start, subjectId: null, note: "" }))} className="flex size-9 items-center justify-center rounded-full text-fg-3 hover:bg-sunken hover:text-danger"><X size={15} aria-hidden /></button>
                        </span>
                      </div>
                    ) : locked ? (
                      <p className="text-small text-fg-3">Gone by</p>
                    ) : (
                      <button type="button" onClick={() => setEditing(s.start)} className="flex min-h-9 w-full items-center gap-2 rounded-xl border border-dashed border-border-strong px-3 text-left text-small text-fg-2 transition-colors hover:border-accent hover:text-accent">
                        <Plus size={14} aria-hidden /> Free. Plan this hour
                      </button>
                    )
                  ) : s.suggestion ? (
                    <div className={clsx("flex items-start gap-3", !mine && "magic-gold-edge -my-1 rounded-r-lg py-1 pl-3")}>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-1.5 text-caption font-semibold text-fg-2"><Dot color={s.suggestion.color} /> {s.suggestion.subject} <span className="font-normal text-fg-3">· {s.suggestion.why}</span></p>
                        <p className="text-small">{s.suggestion.note}</p>
                      </div>
                      {mine ? (
                        <span className="flex shrink-0 items-center gap-1 text-caption font-semibold text-leaf"><Check size={14} aria-hidden /> In your plan</span>
                      ) : (
                        <Button size="sm" variant="secondary" loading={busy === s.start} onClick={(e) => { celebrate(e.currentTarget, { count: 14, emoji: ["✨", "⭐"] }); void run(s.start, () => call("POST", { date, start: s.start })); }}>Add</Button>
                      )}
                    </div>
                  ) : mine ? (
                    <p className="text-small text-fg-2"><span className="font-semibold">Your plan:</span> {mine.subject ? `${mine.subject}. ` : ""}{mine.note}</p>
                  ) : (
                    <p className="text-small text-fg-3">{locked ? "Gone by" : "Free. Kept open for rest or anything else."}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </Card>

      {/* the week ahead */}
      <section aria-labelledby="week-h">
        <SectionHeader title="Your coming week" description={`Next 7 days: ${hours(week.totalFree)} free in all. Your weekly target is ${hours(week.targetHours)}.`} />
        <Card padding="lg" className="!rounded-[var(--radius-tile)]">
          <div className="mb-4 grid grid-cols-3 gap-3 text-center">
            <div><p className="text-h1 tabular-nums">{week.totalSuggested}h</p><p className="text-caption text-fg-3">suggested</p></div>
            <div><p className="text-h1 tabular-nums">{week.totalPlanned}h</p><p className="text-caption text-fg-3">in your plan</p></div>
            <div><p className="text-h1 tabular-nums">{week.targetHours}h</p><p className="text-caption text-fg-3">weekly target</p></div>
          </div>
          {week.subjects.length === 0 ? (
            <p className="text-small text-fg-2">No subjects for this term yet. <Link href="/settings" className="font-semibold text-accent hover:underline">Sync Nexus in Settings</Link> and the week fills in.</p>
          ) : (
            <ul className="space-y-3.5">
              {week.subjects.map((s) => (
                <li key={s.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="flex min-w-0 items-center gap-2 text-small font-semibold"><Dot color={s.color} /> <span className="truncate">{s.name}</span></p>
                    <p className="shrink-0 text-caption tabular-nums text-fg-2">{s.suggestedHours}h suggested{s.plannedHours > 0 ? ` · ${s.plannedHours}h planned` : ""}</p>
                  </div>
                  <div className="mt-1.5 space-y-1" role="img" aria-label={`${s.name}: ${s.suggestedHours} hours suggested, ${s.plannedHours} hours in your plan`}>
                    <div className="h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full" style={{ width: `${(s.suggestedHours / max) * 100}%`, background: s.color }} /></div>
                    {s.plannedHours > 0 && <div className="h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-leaf" style={{ width: `${(s.plannedHours / max) * 100}%` }} /></div>}
                  </div>
                  <p className="mt-1 text-caption text-fg-3">{s.why}</p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 flex items-start gap-2 rounded-xl bg-sunken px-3 py-2 text-caption text-fg-2">
            <Sparkles size={14} className="mt-0.5 shrink-0" aria-hidden />
            Hours go first to subjects with an exam coming up and to your focus subjects, then to subjects with work due or classes this week. Before an exam, the suggestion turns into revision. Change your focus subjects or weekly target in Settings and this changes with them.
          </p>
        </Card>
      </section>

      <section aria-labelledby="friends-h">
        <SectionHeader
          title={`Your friends on StudyNest${friends.length ? ` (${friends.length})` : ""}`}
          action={<Link href="/together" className="text-small font-semibold text-accent hover:underline">{friends.length ? "Study together" : "Find friends"}</Link>}
        />
        {friends.length === 0 ? (
          <Card variant="flat" padding="sm" className="flex items-center gap-3 !rounded-[var(--radius-tile)] text-small text-fg-2">
            <UserPlus size={16} className="shrink-0 text-accent" aria-hidden />
            No friends added yet. Find classmates by name in Study together and invite them.
          </Card>
        ) : (
          <Card padding="sm" className="!rounded-[var(--radius-tile)]">
            <ul className="flex flex-wrap gap-2">
              {friends.map((name, i) => (
                <li key={`${name}-${i}`} className="flex items-center gap-2 rounded-full bg-sunken py-1 pl-1 pr-3 text-small font-medium">
                  <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-accent-soft text-caption font-bold text-accent">{name.charAt(0)}</span>
                  {name}
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-center gap-1.5 text-caption text-fg-3"><Users size={13} aria-hidden /> Only names are shown. Your plan and free hours stay private.</p>
          </Card>
        )}
      </section>

      {dueSoon.length > 0 && (
        <section aria-labelledby="due-h">
          <SectionHeader title="Due soon" action={<Link href="/tasks" className="text-small font-semibold text-accent hover:underline">All tasks</Link>} />
          <Card padding="none" className="divide-y divide-border overflow-hidden !rounded-[var(--radius-tile)]">
            {dueSoon.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-small font-medium">{t.title}</span>
                  {t.subject && <span className="block truncate text-caption text-fg-3">{t.subject}</span>}
                </span>
                <span className="shrink-0 text-caption font-semibold text-fg-2">{t.due}</span>
              </div>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}
