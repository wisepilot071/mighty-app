"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, Plus, Sparkles, Trash2 } from "lucide-react";
import clsx from "clsx";
import { Badge, Button, Card, EmptyState, Field, IconButton, Input, PageHeader, PriorityBadge, SectionHeader, Select, tileTone } from "./ui";
import { Mascot } from "./dash/Mascot";
import { useToast } from "./Toast";
import { PRIORITIES, PRIORITY_LABEL, TASK_TYPES, TASK_TYPE_LABEL, TASK_TYPE_DEFAULT_MINUTES, type Priority, type TaskType } from "@/lib/types";
import { daysBetween, formatMinutes, formatRelativeDate, todayISO } from "@/lib/time";
import type { BreakdownStep } from "@/lib/breakdown";

interface Subject {
  id: string;
  name: string;
  color: string;
}

interface TaskListItem {
  id: string;
  title: string;
  priority: string;
  taskType: string;
  estimatedMinutes: number;
  deadline: string | null;
  status: string;
  subjectName: string | null;
  subjectColor: string | null;
}

export function TasksClient({ subjects, tasks: initialTasks }: { subjects: Subject[]; tasks: TaskListItem[] }) {
  const router = useRouter();
  const toast = useToast();
  const uid = useId();
  const [, startTransition] = useTransition();

  const [tasks, setTasks] = useState(initialTasks);
  const [prevInitialTasks, setPrevInitialTasks] = useState(initialTasks);
  if (initialTasks !== prevInitialTasks) {
    setPrevInitialTasks(initialTasks);
    setTasks(initialTasks);
  }

  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [taskType, setTaskType] = useState<TaskType>("PRACTICE");
  const [priority, setPriority] = useState<Priority>("P2");
  const [estimatedMinutes, setEstimatedMinutes] = useState(TASK_TYPE_DEFAULT_MINUTES.PRACTICE);
  const [deadline, setDeadline] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState<{ taskId: string; steps: BreakdownStep[] } | null>(null);

  const titleError = submitted && !title.trim() ? "Give the task a short name, like “Solve 8 ratio problems”." : null;
  const minutesError = submitted && (!estimatedMinutes || estimatedMinutes < 5) ? "Estimate at least 5 minutes." : null;
  const deadlineError = deadline && deadline < todayISO() ? "That date has already passed. Pick today or later, or leave it empty." : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (!title.trim() || estimatedMinutes < 5 || deadlineError) return;
    setSaving(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), subjectId: subjectId || null, taskType, priority, estimatedMinutes, deadline: deadline || null }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      startTransition(() => {
        setTitle("");
        setSubmitted(false);
        if (data.breakdownSuggestion) {
          setBreakdown({ taskId: data.task.id, steps: data.breakdownSuggestion });
        } else {
          const subject = subjects.find((s) => s.id === subjectId);
          setTasks((prev) => [{ ...data.task, subjectName: subject?.name ?? null, subjectColor: subject?.color ?? null }, ...prev]);
          toast.success("Task added", "The planner will fit it into your next free window.");
        }
        router.refresh();
      });
    } catch {
      toast.error("Couldn't add the task", "Nothing was saved. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function acceptBreakdown() {
    if (!breakdown) return;
    try {
      const res = await fetch(`/api/tasks/${breakdown.taskId}/breakdown`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ steps: breakdown.steps }),
      });
      if (!res.ok) throw new Error();
      toast.success("Split into smaller steps", `${breakdown.steps.length} tasks added.`);
      startTransition(() => {
        setBreakdown(null);
        router.refresh();
      });
    } catch {
      toast.error("Couldn't split the task", "It was kept as one task.");
    }
  }

  function keepAsSingleTask() {
    toast.success("Kept as one task");
    startTransition(() => {
      setBreakdown(null);
      router.refresh();
    });
  }

  async function remove(id: string) {
    if (confirmDelete !== id) {
      setConfirmDelete(id);
      window.setTimeout(() => setConfirmDelete((c) => (c === id ? null : c)), 3000);
      return;
    }
    const previous = tasks;
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setConfirmDelete(null);
    try {
      const res = await fetch(`/api/tasks/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Task deleted");
      startTransition(() => router.refresh());
    } catch {
      setTasks(previous);
      toast.error("Couldn't delete the task", "It's still on your list.");
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader title="Tasks" emoji="✅" description="Add a task once. The planner finds the right time for it." />
      <Mascot lines={[tasks.length ? `${tasks.length} task${tasks.length === 1 ? "" : "s"} waiting for a slot. I will fit them in!` : "Nothing waiting. Add your first task and I will find it a home.", "Big task? I will offer to split it into bite-sized steps.", "Give a deadline and I will push it up the list as it gets close."]} />

      {breakdown && (
        <Card variant="accent" padding="lg" className="animate-enter">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-accent" aria-hidden />
            <p className="text-h3">This is a big one. Split it up?</p>
          </div>
          <p className="mt-1 text-small text-fg-2">Smaller steps are easier to start and to fit into a free hour.</p>
          <ul className="mt-3 divide-y divide-border rounded-[var(--radius-control)] border border-border bg-surface">
            {breakdown.steps.map((s, i) => (
              <li key={i} className="flex items-center justify-between gap-3 px-3 py-2 text-small">
                <span>{s.title}</span>
                <span className="text-meta text-fg-3">{formatMinutes(s.estimatedMinutes)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={keepAsSingleTask}>Keep as one task</Button>
            <Button className="flex-1" onClick={acceptBreakdown}>Split it up</Button>
          </div>
        </Card>
      )}

      <Card padding="lg">
        <h2 className="text-h2">New task</h2>
        <form onSubmit={submit} noValidate className="mt-4 space-y-4">
          <Field label="What needs doing?" htmlFor={`${uid}-title`} required error={titleError}>
            <Input
              id={`${uid}-title`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Solve 8 ratio problems"
              aria-invalid={!!titleError}
              aria-describedby={titleError ? `${uid}-title-error` : undefined}
              autoComplete="off"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Subject" htmlFor={`${uid}-subject`}>
              <Select id={`${uid}-subject`} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Type" htmlFor={`${uid}-type`}>
              <Select
                id={`${uid}-type`}
                value={taskType}
                onChange={(e) => {
                  const t = e.target.value as TaskType;
                  setTaskType(t);
                  setEstimatedMinutes(TASK_TYPE_DEFAULT_MINUTES[t]);
                }}
              >
                {TASK_TYPES.map((t) => <option key={t} value={t}>{TASK_TYPE_LABEL[t]}</option>)}
              </Select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Priority" htmlFor={`${uid}-priority`}>
              <Select id={`${uid}-priority`} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{p} · {PRIORITY_LABEL[p]}</option>)}
              </Select>
            </Field>
            <Field label="Estimate (min)" htmlFor={`${uid}-minutes`} error={minutesError} hint={`Typical: ${TASK_TYPE_DEFAULT_MINUTES[taskType]} min`}>
              <Input id={`${uid}-minutes`} type="number" inputMode="numeric" min={5} step={5} value={estimatedMinutes || ""} aria-invalid={!!minutesError} onChange={(e) => setEstimatedMinutes(Number(e.target.value))} />
            </Field>
            <Field label="Deadline" htmlFor={`${uid}-deadline`} optional error={deadlineError}>
              <Input id={`${uid}-deadline`} type="date" value={deadline} min={todayISO()} aria-invalid={!!deadlineError} onChange={(e) => setDeadline(e.target.value)} />
            </Field>
          </div>

          <Button type="submit" className="w-full" loading={saving}>
            {!saving && <Plus size={15} aria-hidden />}Add task
          </Button>
        </form>
      </Card>

      <section>
        <SectionHeader title="Active tasks" description={tasks.length ? `${tasks.length} waiting to be planned` : undefined} />
        {tasks.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No tasks yet" description="Add your first task above and it will appear in your next plan." />
        ) : (
          <ul className="space-y-2">
            {tasks.map((t) => {
              const overdue = t.deadline ? daysBetween(todayISO(), t.deadline) < 0 : false;
              const confirming = confirmDelete === t.id;
              return (
                <li key={t.id} className={clsx("tile tile-lift animate-tile flex items-center gap-3 p-4", `tile-${tileTone(tasks.indexOf(t))}`)} style={{ ["--d" as string]: `${Math.min(tasks.indexOf(t), 8) * 50}ms` }}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-[var(--tile-fg-2)]">
                      {t.subjectName && (
                        <span className="inline-flex items-center gap-1.5">
                          <span aria-hidden className="size-1.5 rounded-full" style={{ backgroundColor: t.subjectColor ?? "var(--fg-3)" }} />
                          {t.subjectName}
                        </span>
                      )}
                      {t.deadline && <Badge tone={overdue ? "danger" : "neutral"}>{overdue ? "Overdue · " : "Due "}{formatRelativeDate(t.deadline)}</Badge>}
                    </div>
                    <p className="mt-1 truncate text-h3">{t.title}</p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="text-meta text-[var(--tile-fg-2)]">{formatMinutes(t.estimatedMinutes)}</span>
                      <PriorityBadge priority={t.priority} />
                    </div>
                  </div>
                  {confirming ? (
                    <Button size="sm" variant="danger" onClick={() => remove(t.id)}>Confirm delete</Button>
                  ) : (
                    <IconButton label={`Delete ${t.title}`} icon={Trash2} tone="danger" onClick={() => remove(t.id)} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
