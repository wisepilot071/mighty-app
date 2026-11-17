"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpen, Check, Clock, Coffee, PenLine, Pencil, Plus, Smartphone, Sparkles, Trash2, UserPlus, Users, Wand2, X } from "lucide-react";
import clsx from "clsx";
import type { DayPlan, HourSlot, WeekPlan } from "@/lib/hourplan";
import { formatHHMMForDisplay, toMinutes, todayISO } from "@/lib/time";
import { Button, Card, PageHeader, SectionHeader, linkButtonClass } from "../ui";
import { Mascot } from "../dash/Mascot";
import { celebrate } from "../dash/fx";
import { useToast } from "../Toast";
import { PhoneCalendarCard } from "../settings/PhoneCalendarCard";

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

/** Hour choices for the study window (on the hour, like the plan grid). */
const HOUR_OPTIONS = [...Array.from({ length: 19 }, (_, i) => `${String(i + 5).padStart(2, "0")}:00`), "23:59"]; // 5 AM to 11:59 PM

/** The student's study window, always visible on Plan and changed in place. */
function StudyHours({ start, end }: { start: string; end: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const [busy, setBusy] = useState(false);
  const withCurrent = (v: string) => (HOUR_OPTIONS.includes(v) ? HOUR_OPTIONS : [...HOUR_OPTIONS, v].sort());
  const tooShort = toMinutes(to) - toMinutes(from) < 60;

  async function save() {
    if (tooShort) return;
    setBusy(true);
    try {
      const res = await fetch("/api/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ earliestStudyStart: from, dailyEndTime: to }) });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Try again.");
      toast.success("Study hours saved", `Suggestions now go between ${formatHHMMForDisplay(from)} and ${formatHHMMForDisplay(to)}.`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error("That didn't save", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card padding="none" className="!rounded-[var(--radius-tile)]">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"><Clock size={18} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="text-caption font-semibold text-fg-3">Your study hours</p>
          <p className="text-h3 tabular-nums">{formatHHMMForDisplay(start)} – {formatHHMMForDisplay(end)}</p>
        </div>
        {!open && (
          <Button size="sm" variant="secondary" onClick={() => { setFrom(start); setTo(end); setOpen(true); }}>
            <Pencil size={14} aria-hidden /> Change
          </Button>
        )}
      </div>
      {open && (
        <form
          className="flex flex-wrap items-end gap-3 border-t border-border px-4 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="flex flex-col gap-1 text-caption font-semibold text-fg-2">
            From
            <select value={from} onChange={(e) => setFrom(e.target.value)} className="min-h-10 rounded-xl border border-border-strong bg-surface px-3 text-small font-normal text-fg">
              {withCurrent(from).map((h) => <option key={h} value={h}>{formatHHMMForDisplay(h)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-caption font-semibold text-fg-2">
            Until
            <select value={to} onChange={(e) => setTo(e.target.value)} className="min-h-10 rounded-xl border border-border-strong bg-surface px-3 text-small font-normal text-fg">
              {withCurrent(to).map((h) => <option key={h} value={h}>{formatHHMMForDisplay(h)}</option>)}
            </select>
          </label>
          <span className="flex gap-2">
            <Button type="submit" size="sm" loading={busy} disabled={tooShort}>Save</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          </span>
          <p className={clsx("w-full text-caption", tooShort ? "text-danger" : "text-fg-3")}>
            {tooShort ? "Your study hours need to end at least an hour after they start." : "Suggestions only go in these hours. You can still plan any hour yourself."}
          </p>
        </form>
      )}
    </Card>
  );
}

export function HourPlanner({ week, dueSoon, friends = [] }: { week: WeekPlan; dueSoon: { id: string; title: string; subject: string | null; due: string }[]; friends?: string[] }) {
  const router = useRouter();
  const toast = useToast();
  const [date, setDate] = useState(week.days[0].date);
  const [mode, setMode] = useState<Mode>(week.totalPlanned > 0 ? "mine" : "suggested");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showOutside, setShowOutside] = useState(false);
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
  const outside = day.slots.filter((s) => s.kind === "off" && !s.past).length;
  const max = Math.max(1, ...week.subjects.map((s) => Math.max(s.suggestedHours, s.plannedHours)));
  const writeOwn = (s: HourSlot) => {
    setMode("mine");
    setEditing(s.start);
  };

  const lines = [
    day.freeHours === 0 ? "No free hours in your study window on this day. You can still plan over a class or an earlier hour." : mode === "mine" ? "Tap any hour, even a class, and write what you'll do. Your plan, your rules." : `I filled ${hours(day.suggestedHours)} of your ${hours(day.freeHours)} free. The rest stays yours.`,
    "An hour with a name on it gets done far more often than a free one.",
  ];

  /** One hour the student has written (or taken from a suggestion): tick it, change it, clear it. */
  const mineView = (s: HourSlot, insteadOf?: string | null) => {
    const mine = s.mine!;
    return (
      <div className="flex items-start gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={mine.done}
          aria-label={mine.done ? "Mark as not done" : s.ended || date < todayISO() ? "Mark as done" : "You can tick this once the hour is over"}
          title={!mine.done && !(s.ended || date < todayISO()) ? "You can tick this once the hour is over" : undefined}
          disabled={!mine.done && !(s.ended || date < todayISO())}
          onClick={() => run(s.start, () => call("PUT", { date, start: s.start, done: !mine.done }))}
          className={clsx("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-40", mine.done ? "border-leaf bg-leaf text-white" : "border-border-strong hover:border-leaf")}
        >
          {mine.done && <Check size={14} strokeWidth={3} aria-hidden />}
        </button>
        <div className="min-w-0 flex-1">
          {mine.subject && (
            <p className="flex items-center gap-1.5 text-caption font-semibold text-fg-2"><Dot color={mine.color} /> {mine.subject}{mine.source === "SUGGESTED" && <span className="font-normal text-fg-3">· suggested</span>}</p>
          )}
          <p className={clsx("text-small", mine.done && "text-fg-3 line-through")}>{mine.note || "Study time"}</p>
          {insteadOf && <p className="mt-0.5 text-caption text-fg-3">Instead of {insteadOf}</p>}
        </div>
        <span className="flex shrink-0 gap-1">
          <button type="button" aria-label="Change this hour" onClick={() => writeOwn(s)} className="flex size-9 items-center justify-center rounded-full text-fg-3 hover:bg-sunken hover:text-fg"><Pencil size={14} aria-hidden /></button>
          <button type="button" aria-label="Clear this hour" onClick={() => run(s.start, () => call("PUT", { date, start: s.start, subjectId: null, note: "" }))} className="flex size-9 items-center justify-center rounded-full text-fg-3 hover:bg-sunken hover:text-danger"><X size={15} aria-hidden /></button>
        </span>
      </div>
    );
  };

  const editor = (s: HourSlot) => <Editor slot={s} pickable={week.pickable} busy={busy === s.start} onCancel={() => setEditing(null)} onSave={(subjectId, note) => run(s.start, () => call("PUT", { date, start: s.start, subjectId, note }))} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plan"
        emoji="🗓️"
        description="Your hours, one by one. Write your own plan or take the suggestion, then see the week ahead."
        actions={<a href="#phone-calendar" className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-small font-semibold text-fg shadow-1 ring-1 ring-border hover:bg-sunken"><Smartphone size={15} aria-hidden /> Put it on my phone</a>}
      />
      <Mascot lines={lines} />

      <StudyHours start={week.studyStart} end={week.studyEnd} />

      {/* the two ways to plan */}
      <div role="radiogroup" aria-label="How to plan" className="grid gap-3 sm:grid-cols-2">
        {([
          { value: "mine" as const, icon: PenLine, title: "Write my own plan", text: "Tap any hour, even a class, and write what you'll do." },
          { value: "suggested" as const, icon: Sparkles, title: "Suggest a plan for me", text: "Fills your free hours from exams, deadlines and focus subjects." },
        ]).map((o) => {
          const on = mode === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => { setMode(o.value); setEditing(null); }}
              className={clsx("flex items-start gap-3 rounded-[var(--radius-tile)] border-2 px-4 py-3 text-left transition-colors", on ? "border-accent bg-accent-soft" : "border-border bg-surface hover:border-border-strong")}
            >
              <span className={clsx("flex size-9 shrink-0 items-center justify-center rounded-full", on ? "bg-accent text-on-accent" : "bg-sunken text-fg-2")}><o.icon size={16} aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-small font-bold">{o.title}</span>
                <span className="block text-caption text-fg-2">{o.text}</span>
              </span>
            </button>
          );
        })}
      </div>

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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-small text-fg-2">
          {mode === "mine"
            ? `${day.isToday ? "Today" : day.weekday}: ${hours(day.plannedHours)} planned, ${hours(freeLeft)} still free.`
            : `${day.isToday ? "Today" : day.weekday}: ${hours(day.suggestedHours)} suggested out of ${hours(day.freeHours)} free.`}
        </p>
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
              <Wand2 size={14} aria-hidden /> Add all to my plan
            </Button>
          )}
          {day.plannedHours > 0 && (
            <Button size="sm" variant="ghost" loading={busy === "clear"} onClick={() => run("clear", () => call("DELETE", { date }), "Day cleared")}>
              <Trash2 size={14} aria-hidden /> Clear this day
            </Button>
          )}
        </span>
      </div>

      {/* hour by hour */}
      <Card padding="none" className="overflow-hidden !rounded-[var(--radius-tile)]">
        <ol className="divide-y divide-border">
          {outside > 0 && (
            <li className="flex flex-wrap items-center justify-between gap-2 bg-sunken/50 px-4 py-2 text-caption text-fg-3">
              <span>{showOutside ? "Showing the hours outside your study hours too." : `${hours(outside)} outside your study hours ${outside === 1 ? "is" : "are"} hidden.`}</span>
              <button type="button" onClick={() => { setShowOutside((v) => !v); setEditing(null); }} className="font-semibold text-accent hover:underline">
                {showOutside ? "Hide them" : "Show them to plan"}
              </button>
            </li>
          )}
          {gone > 0 && (
            <li className="bg-sunken/50 px-4 py-2 text-caption text-fg-3">Earlier hours today have passed.</li>
          )}
          {mergeClassHours(day.slots.filter((s) => (s.kind !== "off" || showOutside) && !(s.past && !s.mine && (s.kind === "free" || s.kind === "off")))).map((blk) => {
            const s = blk.first;
            const time = (
              <span className="w-[6.25rem] shrink-0 pt-0.5 text-caption font-semibold tabular-nums text-fg-2">
                {rangeLabel(s.start, blk.end)}
              </span>
            );
            // a class or a break is the student's own time too, so it can be planned over
            if (s.kind === "class" || s.kind === "break") {
              const Icon = s.kind === "class" ? BookOpen : Coffee;
              return (
                <li key={s.start} className={clsx("flex items-start gap-3 px-4 py-2.5", !s.mine && "bg-sunken/50")}>
                  {time}
                  <div className="min-w-0 flex-1">
                    {editing === s.start ? (
                      <div className="space-y-2">
                        <p className="flex items-center gap-2 text-caption text-fg-3"><Icon size={13} aria-hidden /> Planning over {s.label}</p>
                        {editor(s)}
                      </div>
                    ) : s.mine ? (
                      mineView(s, s.label)
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2 text-small text-fg-2">
                          <Icon size={14} className="shrink-0" aria-hidden />
                          <span className="min-w-0">
                            <span className="block truncate">{s.label}</span>
                            {blk.detail && <span className="block truncate text-caption text-fg-3">{blk.detail}</span>}
                          </span>
                        </span>
                        {!s.past && s.label !== "Lunch" && (
                          <button type="button" onClick={() => writeOwn(s)} className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-caption font-semibold text-fg-3 hover:bg-surface hover:text-accent">
                            <Pencil size={12} aria-hidden /> Use this hour
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            }
            const mine = s.mine;
            const isOutside = s.kind === "off";
            return (
              <li key={s.start} className={clsx("flex items-start gap-3 px-4 py-3", s.past && "opacity-60", isOutside && !mine && "bg-sunken/30")}>
                {time}
                <div className="min-w-0 flex-1">
                  {editing === s.start ? (
                    editor(s)
                  ) : mine ? (
                    mode === "suggested" && s.suggestion ? (
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-1.5 text-caption font-semibold text-fg-2"><Dot color={s.suggestion.color} /> {s.suggestion.subject} <span className="font-normal text-fg-3">· {s.suggestion.why}</span></p>
                          <p className="text-small">{s.suggestion.note}</p>
                        </div>
                        <span className="flex shrink-0 items-center gap-1 text-caption font-semibold text-leaf"><Check size={14} aria-hidden /> In your plan</span>
                      </div>
                    ) : (
                      mineView(s)
                    )
                  ) : mode === "suggested" && s.suggestion ? (
                    <div className="magic-gold-edge -my-1 flex items-start gap-3 rounded-r-lg py-1 pl-3">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-1.5 text-caption font-semibold text-fg-2"><Dot color={s.suggestion.color} /> {s.suggestion.subject} <span className="font-normal text-fg-3">· {s.suggestion.why}</span></p>
                        <p className="text-small">{s.suggestion.note}</p>
                      </div>
                      <Button size="sm" variant="secondary" loading={busy === s.start} onClick={(e) => { celebrate(e.currentTarget, { count: 14, emoji: ["✨", "⭐"] }); void run(s.start, () => call("POST", { date, start: s.start })); }}>Add</Button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => writeOwn(s)} className="flex min-h-9 w-full items-center gap-2 rounded-xl border border-dashed border-border-strong px-3 text-left text-small text-fg-2 transition-colors hover:border-accent hover:text-accent">
                      <Plus size={14} aria-hidden /> {isOutside ? "Plan this hour" : "Free. Plan this hour"}
                    </button>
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

      {/* study with friends: wears the Study together colour */}
      <section aria-labelledby="friends-h" data-tab="together" className="rounded-[var(--radius-tile)] border border-[color-mix(in_srgb,var(--accent)_22%,var(--border))] bg-[color-mix(in_srgb,var(--accent-soft)_60%,var(--surface))] p-4 md:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent"><Users size={18} aria-hidden /></span>
            <div>
              <h2 id="friends-h" className="section-title text-h3">Study with friends{friends.length ? ` (${friends.length})` : ""}</h2>
              <p className="text-caption text-fg-2">Pick an hour above, then start a shared focus timer with a friend.</p>
            </div>
          </div>
          <Link href="/together" className={linkButtonClass("primary", "sm")}>
            <Users size={14} aria-hidden /> {friends.length ? "Study together now" : "Find friends"}
          </Link>
        </div>
        {friends.length === 0 ? (
          <p className="flex items-center gap-2 text-small text-fg-2">
            <UserPlus size={16} className="shrink-0 text-accent" aria-hidden />
            No friends added yet. Find classmates by name and invite them.
          </p>
        ) : (
          <>
            <ul className="flex flex-wrap gap-2">
              {friends.map((name, i) => (
                <li key={`${name}-${i}`} className="lift-soft flex items-center gap-2 rounded-full bg-surface py-1 pl-1 pr-3 text-small font-medium shadow-1">
                  <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-accent text-caption font-bold text-on-accent">{name.charAt(0)}</span>
                  {name}
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-center gap-1.5 text-caption text-fg-3"><Users size={13} aria-hidden /> Only names are shown. Your plan and free hours stay private.</p>
          </>
        )}
      </section>

      {/* calendar: one tap to put the plan on the phone, in the Calendar colour */}
      <div data-tab="calendar">
        <PhoneCalendarCard />
      </div>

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

/** "6-7 PM", "9-11 AM", "11 AM-1 PM", "11-11:59 PM": the hour range a row covers */
function rangeLabel(start: string, end: string): string {
  const part = (hhmm: string) => {
    let [h, m] = hhmm.split(":").map(Number);
    if (h >= 24) { h = 23; m = 59; }
    return { h12: h % 12 === 0 ? 12 : h % 12, mm: m ? `:${String(m).padStart(2, "0")}` : "", pm: h >= 12 };
  };
  const a = part(start);
  const b = part(end);
  return a.pm === b.pm ? `${a.h12}${a.mm}-${b.h12}${b.mm} ${b.pm ? "PM" : "AM"}` : `${a.h12}${a.mm} ${a.pm ? "PM" : "AM"}-${b.h12}${b.mm} ${b.pm ? "PM" : "AM"}`;
}

/**
 * A class is one row, not one row per hour: back-to-back class hours with the same name merge, and the break after
 * a class (under 30 minutes of the next hour) is part of the block. Hours the student has written on stay separate.
 */
function mergeClassHours(slots: HourSlot[]): { first: HourSlot; end: string; detail: string | null }[] {
  const out: { first: HourSlot; end: string; detail: string | null }[] = [];
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    let end = s.end;
    let last = s;
    if (s.kind === "class" && !s.mine) {
      while (i + 1 < slots.length && slots[i + 1].kind === "class" && !slots[i + 1].mine && slots[i + 1].label === s.label && slots[i + 1].start === last.end) {
        last = slots[++i];
        end = last.end;
      }
    }
    let detail: string | null = null;
    if (s.kind === "class" && s.classes?.length) {
      const all = [s, last].flatMap((x) => x.classes ?? []);
      const first = all.reduce((a, c) => (c.start < a.start ? c : a));
      const latest = all.reduce((a, c) => (c.end > a.end ? c : a));
      detail = `${formatHHMMForDisplay(first.start)} to ${formatHHMMForDisplay(latest.end)}${latest.end < end ? " + break" : ""}`;
    }
    out.push({ first: s, end, detail });
  }
  return out;
}
