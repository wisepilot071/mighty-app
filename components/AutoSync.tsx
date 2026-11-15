"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

const KEY = "studynest-autosync";

/**
 * Keeps the student's Nexus data fresh without them pressing anything: when the last sync is old, it asks for a new
 * one in the background (at most once every half hour per browser) and reloads what is on screen.
 */
export function AutoSync({ lastSyncAt }: { lastSyncAt: string | null }) {
  const router = useRouter();
  const ran = useRef(false);
  useEffect(() => {
    const stale = !lastSyncAt || Date.now() - new Date(lastSyncAt).getTime() > 3 * 3600e3;
    if (!stale || ran.current) return;
    ran.current = true;
    let last = 0;
    try {
      last = Number(sessionStorage.getItem(KEY) ?? 0);
    } catch {}
    if (Date.now() - last < 30 * 60_000) return;
    try {
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {}
    fetch("/api/mesa/sync", { method: "POST" })
      .then((r) => {
        if (r.ok) router.refresh();
      })
      .catch(() => {});
  }, [lastSyncAt, router]);
  return null;
}
