"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import clsx from "clsx";
import { Ring } from "./charts";
import { celebrate } from "./fx";
import { Button } from "../ui";
import { useToast } from "../Toast";

const KEY = "mighty_focus";
type Phase = "idle" | "running" | "paused" | "done";

interface Saved { endAt: number; durationMin: number }

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function read(): Saved | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}
function write(v: Saved | null) {
  try {
    if (v) window.localStorage.setItem(KEY, JSON.stringify(v));
    else window.localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable (private mode etc.) — the timer still works for this tab */
  }
}

export function FocusTimer({ suggestedMinutes, taskTitle }: { suggestedMinutes: number; taskTitle: string | null }) {
  const toast = useToast();
  const btnRef = useRef<HTMLDivElement>(null);
  const baseTitle = useRef("");
  const chips = Array.from(new Set([15, 25, 45, Math.min(60, Math.max(10, suggestedMinutes))])).sort((a, b) => a - b);

  const [durationMin, setDurationMin] = useState(Math.min(60, Math.max(10, suggestedMinutes)) || 25);
  const [phase, setPhase] = useState<Phase>("idle");
  const [remaining, setRemaining] = useState(durationMin * 60_000);
  const endAt = useRef(0);

  const finish = useCallback(() => {
    write(null);
    setPhase("done");
    setRemaining(0);
    celebrate(btnRef.current, { count: 36, emoji: ["⭐", "🎉", "💪"] });
    toast.success("Focus session complete 🎉", "Great work. Mark the task done when you're ready.");
  }, [toast]);

  // pick up a session that was running before a reload
  useEffect(() => {
    baseTitle.current = document.title;
    const id = window.setTimeout(() => {
      const saved = read();
      if (!saved) return;
      setDurationMin(saved.durationMin);
      if (saved.endAt > Date.now()) {
        endAt.current = saved.endAt;
        setRemaining(saved.endAt - Date.now());
        setPhase("running");
      } else {
        write(null);
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (phase !== "running") return;
    const id = window.setInterval(() => {
      const left = endAt.current - Date.now();
      if (left <= 0) {
        window.clearInterval(id);
        document.title = baseTitle.current;
        finish();
      } else {
        setRemaining(left);
        document.title = `${mmss(left)} · Focus`;
      }
    }, 250);
    return () => {
      window.clearInterval(id);
      if (baseTitle.current) document.title = baseTitle.current;
    };
  }, [phase, finish]);

  function start() {
    endAt.current = Date.now() + (phase === "paused" ? remaining : durationMin * 60_000);
    write({ endAt: endAt.current, durationMin });
    if (phase !== "paused") setRemaining(durationMin * 60_000);
    setPhase("running");
  }
  function pause() {
    setRemaining(Math.max(0, endAt.current - Date.now()));
    write(null);
    setPhase("paused");
  }
  function reset() {
    write(null);
    setPhase("idle");
    setRemaining(durationMin * 60_000);
  }
  function pick(min: number) {
    setDurationMin(min);
    setRemaining(min * 60_000);
  }

  const total = durationMin * 60_000;
  const progress = phase === "done" ? 1 : Math.min(1, Math.max(0, 1 - remaining / total));

  return (
    <div className="tile tile-ink relative overflow-hidden p-5">
      <div className="mb-1 flex items-center gap-2 text-caption font-medium text-white/70"><Timer size={14} aria-hidden /> Focus time</div>
      <p className="min-h-5 truncate text-small text-white/90">{taskTitle ? `For: ${taskTitle}` : "One calm block, no distractions."}</p>

      <div ref={btnRef} className={clsx("mx-auto mt-4 w-fit text-white", phase === "running" && "animate-breathe")}>
        <Ring size={168} thickness={14} label="Focus progress" segments={[{ value: Math.max(0.001, progress), color: phase === "done" ? "#ffd24d" : "#4fd8a8", label: "elapsed" }, { value: Math.max(0.001, 1 - progress), color: "transparent", label: "left" }]}>
          <span className="text-h1 tabular" style={{ fontFamily: "var(--font-display)" }} aria-live="off">{phase === "done" ? "Done!" : mmss(remaining)}</span>
          <span className="text-caption text-white/60">{phase === "running" ? "stay with it" : phase === "paused" ? "paused" : phase === "done" ? "nice work" : `${durationMin} min`}</span>
        </Ring>
      </div>

      {phase === "idle" && (
        <div role="radiogroup" aria-label="Session length" className="mt-4 flex justify-center gap-1.5">
          {chips.map((m) => (
            <button key={m} role="radio" aria-checked={durationMin === m} onClick={() => pick(m)} className={clsx("min-h-9 rounded-full px-3.5 text-small font-medium transition-colors", durationMin === m ? "bg-white text-[#121a2b]" : "bg-white/10 text-white/80 hover:bg-white/20")}>
              {m}m
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 flex justify-center gap-2">
        {phase === "running" ? (
          <Button onClick={pause} className="!bg-white !text-[#121a2b]"><Pause size={15} aria-hidden />Pause</Button>
        ) : phase === "done" ? (
          <Button onClick={reset} className="!bg-white !text-[#121a2b]"><RotateCcw size={15} aria-hidden />Go again</Button>
        ) : (
          <Button onClick={start}><Play size={15} aria-hidden />{phase === "paused" ? "Resume" : "Start focus"}</Button>
        )}
        {(phase === "paused" || phase === "running") && (
          <Button variant="ghost" onClick={reset} className="!text-white/80 hover:!bg-white/10 hover:!text-white" aria-label="Reset timer"><RotateCcw size={15} aria-hidden /></Button>
        )}
      </div>
    </div>
  );
}
