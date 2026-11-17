"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, MoveRight } from "lucide-react";
import { useToast } from "@/components/Toast";

/**
 * Answers "did you do it?" for one planned hour on Home: tick it off, and for an hour that has gone by, move it to the
 * next free hour today. Sits beside the card, not inside its link.
 */
export function HourCheckIn({ date, start, past }: { date: string; start: string; past: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<"done" | "move" | null>(null);

  async function call(kind: "done" | "move") {
    setBusy(kind);
    try {
      const res = kind === "done"
        ? await fetch("/api/plan/hours", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date, start, done: true }) })
        : await fetch("/api/plan/hours/move", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date, start }) });
      const body = (await res.json().catch(() => ({}))) as { error?: string; movedTo?: string };
      if (!res.ok) throw new Error(body.error ?? "Try again.");
      if (kind === "done") toast.success("Nice work", "Marked as done.");
      else toast.success("Moved", `Now at ${body.movedTo}.`);
      router.refresh();
    } catch (e) {
      toast.error("That didn't save", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="absolute bottom-4 left-5 z-10 flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy !== null} onClick={() => void call("done")} className="inline-flex items-center gap-1 rounded-full bg-[#1a2230] px-3 py-1.5 text-caption font-semibold text-white disabled:opacity-60">
        <Check size={13} aria-hidden /> {past ? "I did it" : "Done"}
      </button>
      {past && (
        <button type="button" disabled={busy !== null} onClick={() => void call("move")} className="inline-flex items-center gap-1 rounded-full bg-white/85 px-3 py-1.5 text-caption font-semibold text-[#1a2230] disabled:opacity-60">
          <MoveRight size={13} aria-hidden /> Not yet, move it
        </button>
      )}
    </div>
  );
}
