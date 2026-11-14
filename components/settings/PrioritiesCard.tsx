"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Target } from "lucide-react";
import clsx from "clsx";
import { Card } from "../ui";
import { SubjectIcon } from "../SubjectIcon";
import { useToast } from "../Toast";

type Choice = "P0" | "P1" | "P2";
export interface PrioritySubject {
  id: string;
  name: string;
  color: string;
  icon: string;
  priority: string;
}

const CHOICES: { value: Choice; label: string; hint: string }[] = [
  { value: "P0", label: "Focus", hint: "Scheduled first, with a practice task every day" },
  { value: "P1", label: "Extra work", hint: "Boosted, with a practice task every other day" },
  { value: "P2", label: "Normal", hint: "Planned as usual" },
];
const MAX_FOCUS = 3;
const asChoice = (p: string): Choice => (p === "P0" || p === "P1" ? p : "P2");

/** The student decides what the planner puts first. Saved as soon as a choice is made. */
export function PrioritiesCard({ subjects }: { subjects: PrioritySubject[] }) {
  const router = useRouter();
  const toast = useToast();
  const [prio, setPrio] = useState<Record<string, Choice>>(() => Object.fromEntries(subjects.map((s) => [s.id, asChoice(s.priority)])));
  const [busy, setBusy] = useState<string | null>(null);
  const focus = Object.values(prio).filter((p) => p === "P0").length;

  async function choose(id: string, value: Choice) {
    if (prio[id] === value || busy) return;
    if (value === "P0" && focus >= MAX_FOCUS) {
      toast.error(`Up to ${MAX_FOCUS} focus subjects`, "Focus subjects are scheduled first every day, so pick the few that matter most.");
      return;
    }
    const before = prio[id];
    setPrio((p) => ({ ...p, [id]: value }));
    setBusy(id);
    try {
      const res = await fetch(`/api/subjects/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ priority: value }) });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setPrio((p) => ({ ...p, [id]: before }));
      toast.error("Couldn't save that", "Your choice wasn't changed. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card padding="lg">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-[var(--tile-mint)] text-[var(--tile-fg)]"><Target size={18} aria-hidden /></span>
        <div>
          <h2 className="text-h2">What the planner puts first</h2>
          <p className="text-small text-fg-2">Pick up to {MAX_FOCUS} focus subjects and mark any that need extra work. They are scheduled first, every day.</p>
        </div>
      </div>
      {subjects.length === 0 ? (
        <p className="mt-4 text-small text-fg-3">No subjects yet. Sync Nexus below to load this term&apos;s courses.</p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {subjects.map((s) => (
            <li key={s.id} className="flex flex-col gap-2 rounded-2xl border border-border bg-bg p-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex min-w-0 items-center gap-2.5 text-small font-medium">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: s.color, color: "#0b0f1a" }}><SubjectIcon icon={s.icon} size={15} aria-hidden /></span>
                <span className="truncate">{s.name}</span>
              </span>
              <span role="radiogroup" aria-label={`Priority for ${s.name}`} className="flex shrink-0 gap-1 rounded-full bg-sunken p-1">
                {CHOICES.map((c) => (
                  <button
                    key={c.value}
                    role="radio"
                    aria-checked={prio[s.id] === c.value}
                    title={c.hint}
                    disabled={busy === s.id}
                    onClick={() => choose(s.id, c.value)}
                    className={clsx(
                      "min-h-9 rounded-full px-3.5 text-caption font-medium transition-all duration-150 disabled:opacity-60",
                      prio[s.id] === c.value ? (c.value === "P0" ? "bg-[#ffd24d] text-[#2b2100] shadow-1" : c.value === "P1" ? "bg-[#f0568f] text-white shadow-1" : "bg-surface text-fg shadow-1") : "text-fg-2 hover:bg-surface/70"
                    )}
                  >
                    {c.label}
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
