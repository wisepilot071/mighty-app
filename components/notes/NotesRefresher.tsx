"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";

const KEY = "studynest-notes-refresh";
const EVERY_MS = 10 * 60_000;

/**
 * Asks the server to look for new class recordings (at most once every ten minutes per browser), and while notes
 * are still being written it quietly reloads the list so they appear on their own.
 */
export function NotesRefresher({ working }: { working: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const ran = useRef(false);

  async function check(force: boolean) {
    setBusy(true);
    try {
      const res = await fetch("/api/notes/refresh", { method: "POST" });
      if (res.ok) {
        try {
          sessionStorage.setItem(KEY, String(Date.now()));
        } catch {}
        router.refresh();
      }
    } catch {
      // offline or busy: the list on screen is still right
    } finally {
      setBusy(false);
      void force;
    }
  }

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    let last = 0;
    try {
      last = Number(sessionStorage.getItem(KEY) ?? 0);
    } catch {}
    if (Date.now() - last > EVERY_MS) void check(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => router.refresh(), 30_000);
    return () => clearInterval(t);
  }, [working, router]);

  return (
    <button type="button" onClick={() => check(true)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 py-1.5 text-caption font-semibold text-fg-2 hover:bg-sunken disabled:opacity-60">
      {busy ? <Loader2 size={13} className="animate-spin-fast" aria-hidden /> : <RefreshCw size={13} aria-hidden />}
      {busy ? "Looking for new classes…" : working ? "Writing notes…" : "Check for new classes"}
    </button>
  );
}
