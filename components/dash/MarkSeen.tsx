"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Opening the notifications page marks everything on it as seen, so the bell's count goes back to zero. */
export function MarkSeen({ unread }: { unread: number }) {
  const router = useRouter();
  useEffect(() => {
    if (unread === 0) return;
    // leave the "new" dots on screen for this visit; the bell updates right away
    const t = window.setTimeout(() => {
      void fetch("/api/notifications/seen", { method: "POST" }).then((r) => r.ok && router.refresh());
    }, 1500);
    return () => window.clearTimeout(t);
  }, [unread, router]);
  return null;
}
