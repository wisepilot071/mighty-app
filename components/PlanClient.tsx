"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import { AlertTriangle, CalendarDays, ListChecks, Plus, RefreshCw } from "lucide-react";
import { Badge, Button, Card, EmptyState, PageHeader, PriorityBadge, SectionHeader, Segmented, Skeleton, tileTone } from "./ui";
import { useToast } from "./Toast";
import { Mascot } from "./dash/Mascot";
import clsx from "clsx";
import type { TaskRowData } from "./TaskRow";
import { formatHHMMForDisplay, formatMinutes } from "@/lib/time";
import type { PlanMode } from "@/lib/types";

// Drag-and-drop needs real pointer/layout measurements, so it's client-only —
// rendering it on the server produces aria ids that can't match the client's
// hydration pass (dnd-kit assigns them from a runtime counter).
const SortableTaskList = dynamic(() => import("./SortableTaskList").then((m) => m.SortableTaskList), {
  ssr: false,
  loading: () => (
    <div className="space-y-2" aria-hidden>
      <Skeleton className="h-20 rounded-[var(--radius-card)]" />
      <Skeleton className="h-20 rounded-[var(--radius-card)]" />
    </div>
  ),
});

interface ScheduledBlock {
  taskId: string;
  title: string;
  subjectName: string | null;
  subjectColor: string | null;
  priority: string;
  start: string;
  end: string;
  minutes: number;
  isContinuation?: boolean;
  reason: string[];
}

interface Suggestion {
  capacity: { usableMinutes: number; bufferMinutes: number; windowStart: string; windowEnd: string };
  scheduled: ScheduledBlock[];
  overflow: { taskId: string; title: string; subjectName: string | null; priority: string; remainingMinutes: number; classification: string }[];
  warnings: string[];
}

const MODES: { value: PlanMode; label: string; hint: string }[] = [
  { value: "BALANCED", label: "Balanced", hint: "A mix of new learning, practice and revision." },
  { value: "DEADLINE", label: "Deadline", hint: "Urgent assignments and exams come first." },
  { value: "MEMORY", label: "Memory", hint: "Revision and weak topics come first." },
];

const CLASSIFICATION: Record<string, string> = {
  DO_TODAY: "Do today",
  MOVE: "Move to tomorrow",
  DEFER: "Defer",
  OPTIONAL: "Optional",
};

export function PlanClient({
  date,
  dateLabel,
  acceptedTasks,
  hasUnconfirmedEvents,
}: {
  date: string;
  dateLabel: string;
  acceptedTasks: TaskRowData[];
  hasUnconfirmedEvents: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [, startTransition] = useTransition();
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [mode, setMode] = useState<PlanMode>("BALANCED");
  const [loading, setLoading] = useState(false);
  const [accepting, setAccepting] = useState(false);

  async function load(nextMode: PlanMode, now?: string) {
    setLoading(true);
    try {
      const res = await fetch(`/api/plan/today?date=${date}&mode=${nextMode}${now ? `&now=${now}` : ""}`);
      if (!res.ok) throw new Error();
      const data: { plan: Suggestion } = await res.json();
      setSuggestion(data.plan);
    } catch {
      toast.error("Couldn't build the plan", "Your existing plan is untouched. Try again.");
    } finally {
      setLoading(false);
    }
  }

  function chooseMode(next: PlanMode) {
    setMode(next);
    if (suggestion) load(next);
  }

  function recalculateRemaining() {
    const n = new Date();
    load(mode, `${String(n.getHours()).padStart(2, "0")}:${String(n.getMinutes()).padStart(2, "0")}`);
  }

  async function accept() {
    if (!suggestion) return;
    setAccepting(true);
    try {
      const res = await fetch("/api/plan/today", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, scheduled: suggestion.scheduled }),
      });
      if (!res.ok) throw new Error();
      toast.success("Plan saved", `${suggestion.scheduled.length} block${suggestion.scheduled.length === 1 ? "" : "s"} added to today.`);
      startTransition(() => {
        setSuggestion(null);
        router.refresh();
      });
    } catch {
      toast.error("Couldn't save the plan", "Nothing was changed. Try again.");
    } finally {
      setAccepting(false);
    }
  }

  const plannedMinutes = suggestion?.scheduled.reduce((s, b) => s + b.minutes, 0) ?? 0;
  const showBuilder = acceptedTasks.length === 0 || suggestion;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Today's plan"
        emoji="🗓️"
        description={dateLabel}
        actions={
          <>
            <Link href="/calendar"><Button variant="secondary" size="sm"><CalendarDays size={14} aria-hidden />Calendar</Button></Link>
            <Link href="/tasks"><Button variant="secondary" size="sm"><Plus size={14} aria-hidden />Add task</Button></Link>
          </>
        }
      />

      <div className="mb-6"><Mascot lines={[acceptedTasks.length ? `${acceptedTasks.filter((t) => t.status !== "COMPLETED").length} to go today. Tap a circle when you finish one!` : "Let me build today from the time you really have.", "Drag a task by its handle to reorder. I will fix the times.", "I leave a buffer on purpose. Life happens."]} /></div>

      {hasUnconfirmedEvents && (
        <Card variant="flat" padding="sm" className="mb-6 flex items-center justify-between gap-3 border-warning/40">
          <p className="text-small">Calendar events are waiting for your confirmation. They won&apos;t affect the plan until you do.</p>
          <Link href="/calendar"><Button size="sm" variant="secondary">Review</Button></Link>
        </Card>
      )}

      {acceptedTasks.length > 0 && !suggestion && (
        <section className="space-y-3">
          <SectionHeader
            title="Timeline"
            description="Drag to reorder — times adjust automatically."
            action={
              <Button variant="ghost" size="sm" onClick={() => load(mode)} loading={loading}>
                {!loading && <RefreshCw size={13} aria-hidden />}Regenerate
              </Button>
            }
          />
          <SortableTaskList tasks={acceptedTasks} date={date} />
          <Button variant="secondary" className="w-full" onClick={recalculateRemaining} loading={loading}>
            Recalculate the rest of today
          </Button>
        </section>
      )}

      {showBuilder && (
        <Card padding="lg" className="space-y-5">
          <div>
            <h2 className="text-h2">{suggestion ? "Suggested plan" : "Build today's plan"}</h2>
            <p className="mt-1 text-small text-fg-2">{MODES.find((m) => m.value === mode)?.hint}</p>
          </div>
          <Segmented label="Plan style" value={mode} onChange={chooseMode} options={MODES.map(({ value, label }) => ({ value, label }))} />

          {!suggestion && (
            <Button className="w-full" onClick={() => load(mode)} loading={loading}>
              {loading ? "Building…" : "Generate plan"}
            </Button>
          )}

          {suggestion && (
            <div className="space-y-5">
              {suggestion.warnings.length > 0 && (
                <div role="status" className="flex gap-2.5 rounded-[var(--radius-control)] bg-warning/10 p-3 text-small text-warning">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
                  <div className="space-y-0.5">{suggestion.warnings.map((w, i) => <p key={i}>{w}</p>)}</div>
                </div>
              )}

              <dl className="grid grid-cols-2 gap-4 border-y border-border py-3">
                <div>
                  <dt className="text-caption text-fg-3">Available</dt>
                  <dd className="text-h3 tabular">{formatMinutes(suggestion.capacity.usableMinutes)}</dd>
                  <dd className="text-caption text-fg-3 text-meta">{formatHHMMForDisplay(suggestion.capacity.windowStart)}–{formatHHMMForDisplay(suggestion.capacity.windowEnd)}</dd>
                </div>
                <div>
                  <dt className="text-caption text-fg-3">Planned</dt>
                  <dd className="text-h3 tabular">{formatMinutes(plannedMinutes)}</dd>
                  <dd className="text-caption text-fg-3">{formatMinutes(suggestion.capacity.bufferMinutes)} kept as buffer</dd>
                </div>
              </dl>

              {suggestion.scheduled.length === 0 ? (
                <EmptyState icon={ListChecks} title="Nothing to schedule" description="Add a task, or check that your study window and calendar leave some free time." action={<Link href="/tasks"><Button size="sm">Add task</Button></Link>} />
              ) : (
                <ol className="space-y-1.5">
                  {suggestion.scheduled.map((b, i) => (
                    <li key={i} className={clsx("tile animate-tile flex items-center gap-3 p-3.5", `tile-${tileTone(i)}`)} style={{ ["--d" as string]: `${i * 70}ms` }}>
                      <span className="w-16 shrink-0 rounded-full bg-white/80 px-2 py-1 text-center text-meta text-[#1a2230]">{formatHHMMForDisplay(b.start)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-small font-medium">{b.title}{b.isContinuation && <span className="ml-2 text-caption font-normal text-fg-3">continued</span>}</p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-caption text-[var(--tile-fg-2)]">
                          {b.subjectName && (<><span aria-hidden className="size-1.5 rounded-full" style={{ backgroundColor: b.subjectColor ?? "var(--fg-3)" }} />{b.subjectName}</>)}
                        </p>
                      </div>
                      <PriorityBadge priority={b.priority} short />
                      <span className="w-10 shrink-0 text-right text-meta text-[var(--tile-fg-2)]">{b.minutes}m</span>
                    </li>
                  ))}
                </ol>
              )}

              {suggestion.overflow.length > 0 && (
                <div>
                  <p className="mb-2 text-small font-medium">Doesn&apos;t fit today</p>
                  <ul className="space-y-1.5">
                    {suggestion.overflow.map((o) => (
                      <li key={o.taskId} className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-sunken px-3 py-2 text-small">
                        <span className="truncate">{o.title}</span>
                        <Badge tone={o.classification === "DO_TODAY" ? "danger" : "neutral"}>{CLASSIFICATION[o.classification] ?? o.classification}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setSuggestion(null)}>Discard</Button>
                <Button className="flex-1" onClick={accept} loading={accepting} disabled={suggestion.scheduled.length === 0}>
                  Accept plan
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
