"use client";

import { useEffect } from "react";

/** Tells the app "this student is here" once a minute while the tab is visible, so classmates can see who is online. */
export function PresenceBeat() {
  useEffect(() => {
    const beat = () => {
      if (document.visibilityState === "visible") void fetch("/api/presence", { method: "POST" }).catch(() => {});
    };
    beat();
    const id = window.setInterval(beat, 60_000);
    document.addEventListener("visibilitychange", beat);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", beat);
    };
  }, []);
  return null;
}
