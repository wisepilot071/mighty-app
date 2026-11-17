"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatHHMMForDisplay } from "@/lib/time";

interface Due { id: string; date: string; start: string; end: string; note: string; subject: string | null }

const LATER_KEY = "studynest_checkin_later";

/**
 * Asks "did you do it?" about planned study hours (never classes) once their time is over: right away if the student
 * is on the platform when the hour ends, and on arrival for anything that ended while they were away. Hours the
 * student closes with "Later" are not asked again until the next visit.
 */
export function CheckInPrompt() {
  const router = useRouter();
  const [due, setDue] = useState<Due[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/plan/hours/due", { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as { due: Due[] };
      let later: string[] = [];
      try { later = JSON.parse(sessionStorage.getItem(LATER_KEY) ?? "[]") as string[]; } catch { /* ignore */ }
      setDue(body.due.filter((d) => !later.includes(d.id)));
    } catch { /* offline: ask again next minute */ }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [load]);

  const item = due[0];
  if (!item) return null;
  const isToday = item.date === new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  async function answer(a: "done" | "missed" | "move") {
    setBusy(true);
    setError(null);
    try {
      const res = a === "move"
        ? await fetch("/api/plan/hours/move", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: item.date, start: item.start }) })
        : await fetch("/api/plan/hours/answer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: item.date, start: item.start, answer: a }) });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Try again.");
      setDue((d) => d.slice(1));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }

  function later() {
    try {
      const cur = JSON.parse(sessionStorage.getItem(LATER_KEY) ?? "[]") as string[];
      sessionStorage.setItem(LATER_KEY, JSON.stringify([...cur, ...due.map((d) => d.id)]));
    } catch { /* ignore */ }
    setDue([]);
  }

  const day = isToday ? "today" : new Date(item.date + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="checkin-h" className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-[var(--radius-tile)] bg-surface p-5 shadow-xl">
        <p className="text-caption font-semibold text-fg-3">{due.length > 1 ? `${due.length} planned hours to check` : "Quick check"}</p>
        <h2 id="checkin-h" className="mt-1 text-h2">Did you complete your {formatHHMMForDisplay(item.start)} to {formatHHMMForDisplay(item.end)} study {day}?</h2>
        <p className="mt-2 text-small text-fg-2">
          {item.subject && <strong className="font-semibold">{item.subject}: </strong>}
          {item.note || "Study time"}
        </p>
        {error && <p className="mt-2 text-caption text-danger">{error}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void answer("done")} className="rounded-full bg-[#1a2230] px-4 py-2 text-small font-semibold text-white disabled:opacity-60">Yes, I did it</button>
          {isToday && <button type="button" disabled={busy} onClick={() => void answer("move")} className="rounded-full border border-border-strong px-4 py-2 text-small font-semibold disabled:opacity-60">Not yet, move it</button>}
          <button type="button" disabled={busy} onClick={() => void answer("missed")} className="rounded-full border border-border-strong px-4 py-2 text-small font-semibold text-fg-2 disabled:opacity-60">No, I skipped it</button>
          <button type="button" disabled={busy} onClick={later} className="px-2 py-2 text-small font-medium text-fg-3 hover:text-fg">Later</button>
        </div>
      </div>
    </div>
  );
}
