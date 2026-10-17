"use client";

import { formatHHMMForDisplay, toHHMM } from "@/lib/time";

export const DAY_MIN = 6 * 60; // 06:00
export const DAY_MAX = 24 * 60; // midnight
const SPAN = DAY_MAX - DAY_MIN;
const pos = (m: number) => `${Math.max(0, Math.min(100, ((m - DAY_MIN) / SPAN) * 100))}%`;

/**
 * A whole day as a sky: sunrise → daylight → dusk → night. Your study window glows,
 * everything outside it dims, and a break shows up as a little pink pill.
 */
export function DayTrack({ start, end, breakStart, breakEnd }: { start: number; end: number; breakStart?: number; breakEnd?: number }) {
  const hasBreak = breakStart !== undefined && breakEnd !== undefined && breakEnd > breakStart;
  const text = `Study window ${formatHHMMForDisplay(toHHMM(start))} to ${formatHHMMForDisplay(toHHMM(end))}${hasBreak ? `, break ${formatHHMMForDisplay(toHHMM(breakStart!))} to ${formatHHMMForDisplay(toHHMM(breakEnd!))}` : ""}`;
  return (
    <div role="img" aria-label={text} className="relative h-24 overflow-hidden rounded-[22px] ring-1 ring-white/15">
      {/* the sky */}
      <span aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(90deg,#ff9a5b 0%,#ffd98a 14%,#7cc4ff 34%,#6aa9f5 55%,#f0568f 74%,#4a3a9c 88%,#141a3a 100%)" }} />
      {/* dimmed before/after the window */}
      <span aria-hidden className="absolute inset-y-0 left-0 bg-[#0b0f1a]/70 transition-[width] duration-300" style={{ width: pos(start) }} />
      <span aria-hidden className="absolute inset-y-0 right-0 bg-[#0b0f1a]/70 transition-[width] duration-300" style={{ width: `calc(100% - ${pos(end)})` }} />
      {/* the window */}
      <span aria-hidden className="absolute inset-y-0 rounded-2xl border-2 border-white/90 shadow-[0_0_26px_rgb(255_255_255/0.45)] transition-[left,width] duration-300" style={{ left: pos(start), width: `calc(${pos(end)} - ${pos(start)})` }} />
      {/* the break */}
      {hasBreak && (
        <span aria-hidden className="absolute inset-y-3 flex items-center justify-center rounded-full bg-[#f0568f] text-lg shadow-lg transition-[left,width] duration-300" style={{ left: pos(breakStart!), width: `calc(${pos(breakEnd!)} - ${pos(breakStart!)})`, minWidth: "1.75rem" }}>
          <span className="animate-wobble">☕</span>
        </span>
      )}
      {/* the sun and moon ride the handles */}
      <span aria-hidden className="absolute top-1 -translate-x-1/2 text-xl transition-[left] duration-300" style={{ left: pos(start) }}>🌅</span>
      <span aria-hidden className="absolute bottom-1 -translate-x-1/2 text-xl transition-[left] duration-300" style={{ left: pos(end) }}>🌙</span>
      {["6a", "12p", "6p", "12a"].map((l, i) => (
        <span key={l} aria-hidden className="absolute bottom-1 text-meta text-white/70" style={{ left: `${i * 33.333}%`, transform: i === 3 ? "translateX(-110%)" : i === 0 ? "translateX(6px)" : "translateX(-50%)" }}>{l}</span>
      ))}
    </div>
  );
}
