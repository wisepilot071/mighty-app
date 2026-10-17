"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleSlash, Info } from "lucide-react";
import clsx from "clsx";
import { Button, Field, IconButton, PriorityBadge, Segmented, Textarea, Input } from "./ui";
import { useToast } from "./Toast";
import { celebrate } from "./dash/fx";
import { formatMinutes, formatHHMMForDisplay } from "@/lib/time";
import { MISSED_REASONS } from "@/lib/types";

export interface TaskRowData {
  id: string;
  title: string;
  subjectName: string | null;
  subjectColor: string | null;
  priority: string;
  taskType: string;
  estimatedMinutes: number;
  status: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  topicId: string | null;
  reason?: string[];
}

const CONFIDENCE_LABEL: Record<number, string> = { 1: "Lost", 2: "Shaky", 3: "Okay", 4: "Solid", 5: "Could teach it" };

export function TaskRow({ task, showTime = true, featured = false }: { task: TaskRowData; showTime?: boolean; featured?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const uid = useId();
  const checkRef = useRef<HTMLButtonElement>(null);
  const submitRef = useRef<HTMLDivElement>(null);
  const [, startTransition] = useTransition();
  const [mode, setMode] = useState<"idle" | "complete" | "skip" | "why">("idle");
  const [actualMinutes, setActualMinutes] = useState(task.estimatedMinutes);
  const [whatLearned, setWhatLearned] = useState("");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [recall, setRecall] = useState<"YES" | "SOMEWHAT" | "NO" | null>(null);
  const [saving, setSaving] = useState(false);
  const [triedSubmit, setTriedSubmit] = useState(false);

  const done = task.status === "COMPLETED";
  const needsConfidence = !!task.topicId;
  const confidenceError = triedSubmit && needsConfidence && confidence == null ? "Rate how well you know it so the next review is timed right." : null;
  const minutesError = actualMinutes < 1 ? "Enter how many minutes it took." : null;

  const toggle = (next: typeof mode) => setMode((m) => (m === next ? "idle" : next));

  async function patch(body: Record<string, unknown>) {
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("request failed");
    return res.json();
  }

  async function submitComplete() {
    setTriedSubmit(true);
    if (minutesError || (needsConfidence && confidence == null)) return;
    setSaving(true);
    try {
      const data = await patch({
        status: "COMPLETED",
        actualMinutes,
        whatLearned: whatLearned || null,
        confidence: needsConfidence ? confidence : null,
        recallResult: needsConfidence ? recall : null,
      });
      celebrate(submitRef.current ?? checkRef.current);
      toast.success(
        "Marked complete",
        data.revision ? `Next review in ${data.revision.intervalDays} day${data.revision.intervalDays === 1 ? "" : "s"}.` : undefined
      );
      startTransition(() => {
        setMode("idle");
        router.refresh();
      });
    } catch {
      toast.error("Couldn't save that", "Nothing was changed. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  async function submitSkip(reason: string) {
    setSaving(true);
    try {
      await patch({ status: "NOT_STARTED", missedReason: reason, scheduledDate: null, scheduledStart: null, scheduledEnd: null });
      toast.success("Taken off today's plan", "It stays on your list and will be rescheduled.");
      startTransition(() => {
        setMode("idle");
        router.refresh();
      });
    } catch {
      toast.error("Couldn't move that task", "Try again in a moment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      id={`task-${task.id}`}
      className={clsx(
        "rounded-[var(--radius-card)] border bg-surface transition-colors duration-150",
        featured ? "border-border-strong p-4 shadow-1 md:p-5" : "border-border p-3 hover:border-border-strong",
        done && "opacity-60"
      )}
    >
      <div className="flex items-start gap-3">
        <button
          ref={checkRef}
          onClick={() => !done && toggle("complete")}
          disabled={done}
          aria-label={done ? "Completed" : `Mark "${task.title}" complete`}
          aria-expanded={mode === "complete"}
          className={clsx(
            "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
            done ? "border-accent bg-accent text-on-accent" : "border-border-strong text-transparent hover:border-accent hover:text-accent"
          )}
        >
          <Check size={13} strokeWidth={3} aria-hidden />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-fg-3">
            {showTime && task.scheduledStart && <span className="text-meta text-fg-2">{formatHHMMForDisplay(task.scheduledStart)}</span>}
            {task.subjectName && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-1.5 rounded-full" style={{ backgroundColor: task.subjectColor ?? "var(--fg-3)" }} />
                {task.subjectName}
              </span>
            )}
          </div>
          <p className={clsx("mt-1 text-fg", featured ? "text-h2" : "text-small font-medium", done && "line-through")}>{task.title}</p>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-meta text-fg-3">{formatMinutes(task.estimatedMinutes)}</span>
            <PriorityBadge priority={task.priority} />
          </div>
        </div>

        {!done && (
          <div className="-mr-1 -mt-1 flex shrink-0 items-center">
            {task.reason && task.reason.length > 0 && <IconButton label="Why this task?" icon={Info} onClick={() => toggle("why")} aria-expanded={mode === "why"} />}
            <IconButton label="Couldn't finish this" icon={CircleSlash} onClick={() => toggle("skip")} aria-expanded={mode === "skip"} />
          </div>
        )}
      </div>

      {mode === "why" && task.reason && (
        <div className="animate-enter mt-3 border-t border-border pt-3">
          <p className="text-small font-medium text-fg">Scheduled because</p>
          <ul className="mt-1.5 space-y-1 text-small text-fg-2">
            {task.reason.map((r, i) => (
              <li key={i} className="flex gap-2"><span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-fg-3" />{r}</li>
            ))}
          </ul>
        </div>
      )}

      {mode === "complete" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitComplete();
          }}
          className="animate-enter mt-4 space-y-4 border-t border-border pt-4"
          noValidate
        >
          <Field label="Time it took" htmlFor={`${uid}-min`} error={minutesError} hint="Minutes — this makes future estimates more honest.">
            <div className="flex items-center gap-2">
              <Input id={`${uid}-min`} type="number" inputMode="numeric" min={1} value={actualMinutes} aria-invalid={!!minutesError} onChange={(e) => setActualMinutes(Number(e.target.value))} className="w-28" />
              <span className="text-small text-fg-3">min</span>
            </div>
          </Field>

          {needsConfidence && (
            <>
              <Field label="What did you learn?" htmlFor={`${uid}-learned`} optional hint="One or two sentences in your own words.">
                <Textarea id={`${uid}-learned`} rows={2} value={whatLearned} onChange={(e) => setWhatLearned(e.target.value)} placeholder="e.g. RAG retrieves chunks before the model answers." />
              </Field>
              <div>
                <p id={`${uid}-conf`} className="mb-1.5 text-small font-medium">How well do you know it? <span className="text-danger" aria-hidden>*</span></p>
                <div role="radiogroup" aria-labelledby={`${uid}-conf`} className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={confidence === n}
                      aria-label={`${n} of 5, ${CONFIDENCE_LABEL[n]}`}
                      onClick={() => setConfidence(n)}
                      className={clsx(
                        "min-h-11 rounded-[var(--radius-control)] border text-small font-medium transition-colors duration-150 md:min-h-10",
                        confidence === n ? "border-accent bg-accent text-on-accent" : "border-border-strong hover:bg-sunken"
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <div className="mt-1 flex justify-between text-caption text-fg-3"><span>Lost</span><span>Could teach it</span></div>
                {confidenceError && <p role="alert" className="mt-1.5 text-caption text-danger">{confidenceError}</p>}
              </div>
              <div>
                <p className="mb-1.5 text-small font-medium">Could you explain it without notes?</p>
                <Segmented
                  label="Explain without notes"
                  value={(recall ?? "") as "YES" | "SOMEWHAT" | "NO" | ""}
                  onChange={(v) => setRecall(v || null)}
                  options={[{ value: "YES", label: "Yes" }, { value: "SOMEWHAT", label: "Somewhat" }, { value: "NO", label: "Not yet" }]}
                />
              </div>
            </>
          )}

          <div ref={submitRef} className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => setMode("idle")}>Cancel</Button>
            <Button type="submit" loading={saving} className="flex-1">Mark complete</Button>
          </div>
        </form>
      )}

      {mode === "skip" && (
        <div className="animate-enter mt-3 border-t border-border pt-3">
          <p className="text-small font-medium text-fg">What got in the way?</p>
          <p className="mt-0.5 text-caption text-fg-3">No judgement — this helps the planner estimate better.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {MISSED_REASONS.map((r) => (
              <button
                key={r}
                onClick={() => submitSkip(r)}
                disabled={saving}
                className="min-h-10 rounded-[var(--radius-control)] border border-border-strong px-3 text-small text-fg-2 transition-colors duration-150 hover:bg-sunken hover:text-fg disabled:opacity-50"
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
