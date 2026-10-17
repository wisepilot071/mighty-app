"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Button, Card, InlineError, PriorityBadge } from "./ui";
import { useToast } from "./Toast";
import { formatMinutes, toHHMM, toMinutes, todayISO } from "@/lib/time";

interface PickResult {
  pick: {
    task: { id: string; title: string; subjectName: string | null; priority: string; estimatedMinutes: number };
    reasons: string[];
    suggestedMinutes: number;
  } | null;
  minutesAvailable: number;
  windowEnd: string;
}

export function NowButton({ variant = "secondary", label = "What should I study now?" }: { variant?: "primary" | "secondary" | "ghost"; label?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [result, setResult] = useState<PickResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [excluded, setExcluded] = useState<string[]>([]);

  async function check(excludeIds: string[] = []) {
    setLoading(true);
    setFailed(false);
    try {
      const params = new URLSearchParams();
      excludeIds.forEach((id) => params.append("exclude", id));
      const res = await fetch(`/api/plan/now?${params.toString()}`);
      if (!res.ok) throw new Error();
      setResult(await res.json());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  function chooseAnother() {
    if (!result?.pick) return;
    const next = [...excluded, result.pick.task.id];
    setExcluded(next);
    check(next);
  }

  async function start() {
    if (!result?.pick) return;
    const { task, suggestedMinutes } = result.pick;
    setStarting(true);
    const now = new Date();
    const startMin = now.getHours() * 60 + now.getMinutes();
    try {
      const res = await fetch("/api/plan/today", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: todayISO(),
          scheduled: [{ taskId: task.id, start: toHHMM(startMin), end: toHHMM(Math.min(toMinutes("23:59"), startMin + suggestedMinutes)) }],
        }),
      });
      if (!res.ok) throw new Error();
      toast.success("Added to today's plan", `${task.title} · ${formatMinutes(suggestedMinutes)}`);
      router.push(`/plan#task-${task.id}`);
      router.refresh();
    } catch {
      toast.error("Couldn't start that", "Try again in a moment.");
    } finally {
      setStarting(false);
    }
  }

  if (failed) return <InlineError title="Couldn't get a recommendation" onRetry={() => check(excluded)}>Your plan is unchanged.</InlineError>;

  if (!result) {
    return (
      <Button variant={variant} onClick={() => check()} loading={loading}>
        {!loading && <Sparkles size={15} aria-hidden />}
        {loading ? "Thinking…" : label}
      </Button>
    );
  }

  if (!result.pick) {
    return (
      <Card variant="flat" className="animate-enter">
        <p className="text-small font-medium">Nothing fits right now</p>
        <p className="mt-0.5 text-caption text-fg-2">
          {result.minutesAvailable <= 0
            ? "There's no realistic study window left today. Tomorrow is a fresh start."
            : `You have ${formatMinutes(result.minutesAvailable)} before ${result.windowEnd}, which is less than anything on your list needs.`}
        </p>
        <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => setResult(null)}>Dismiss</Button>
      </Card>
    );
  }

  const { task, reasons, suggestedMinutes } = result.pick;
  return (
    <Card variant="accent" className="animate-enter">
      <p className="text-caption font-medium text-accent">Suggested now</p>
      <p className="mt-1 text-h3">{task.title}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-caption text-fg-2">
        {task.subjectName && <span>{task.subjectName}</span>}
        <span className="text-meta">{formatMinutes(suggestedMinutes)}</span>
        <PriorityBadge priority={task.priority} short />
      </div>
      <p className="mt-2 text-caption text-fg-2">Why: {reasons.join(" · ")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={start} loading={starting}>Start {formatMinutes(suggestedMinutes)}</Button>
        <Button variant="secondary" onClick={chooseAnother} loading={loading}>Something else</Button>
        <Button variant="ghost" onClick={() => setResult(null)}>Close</Button>
      </div>
    </Card>
  );
}
