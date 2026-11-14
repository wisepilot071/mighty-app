"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import clsx from "clsx";
import { Card } from "../ui";
import { useToast } from "../Toast";

/** Whether classmates can find this student by name and invite them to study together. Saved as soon as it is flipped. */
export function VisibilityCard({ initial }: { initial: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function flip() {
    if (busy) return;
    const next = !on;
    setOn(next);
    setBusy(true);
    try {
      const res = await fetch("/api/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ showInDirectory: next }) });
      if (!res.ok) throw new Error();
      toast.success(next ? "Classmates can find you" : "You're hidden from classmates");
      router.refresh();
    } catch {
      setOn(!next);
      toast.error("Couldn't save that", "Your choice wasn't changed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card padding="lg">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--tile-yellow)] text-[var(--tile-fg)]"><Users size={18} aria-hidden /></span>
          <div>
            <h2 className="text-h2">Study together</h2>
            <p className="text-small text-fg-2">Let classmates find you by name and invite you to study together. Only your name and whether you&apos;re online are shown. Never your courses, marks or plans.</p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Show me to classmates"
          onClick={flip}
          disabled={busy}
          className={clsx("relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-60", on ? "bg-accent" : "bg-sunken ring-1 ring-border-strong")}
        >
          <span className={clsx("absolute top-0.5 size-6 rounded-full bg-white shadow-1 transition-all duration-200", on ? "left-[1.375rem]" : "left-0.5")} />
        </button>
      </div>
    </Card>
  );
}
