"use client";

import { Check } from "lucide-react";
import clsx from "clsx";
import { Owl } from "../Owl";

/** A friendly progress track: finished steps turn green, and Nesty rides along to the current one. */
export function Journey({ steps, current }: { steps: string[]; current: number }) {
  const pct = (current / (steps.length - 1)) * 100;
  return (
    <div className="relative mx-auto w-full max-w-xl px-6 pt-4" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={current + 1} aria-label={`Step ${current + 1} of ${steps.length}: ${steps[current]}`}>
      <div className="relative h-16">
        <span className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-[#ecdcb8]" />
        <span
          className="absolute left-0 top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-gradient-to-r from-leaf to-sun transition-[width] duration-[900ms] ease-[cubic-bezier(0.3,1.2,0.4,1)]"
          style={{ width: `${pct}%` }}
        />
        {steps.map((label, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <span key={label} className="absolute top-1/2 w-max -translate-x-1/2 -translate-y-1/2" style={{ left: `${(i / (steps.length - 1)) * 100}%` }}>
              <span
                className={clsx(
                  "flex size-9 items-center justify-center rounded-full border-[3px] text-caption font-extrabold transition-all duration-500",
                  done && "border-white bg-leaf text-white shadow-[0_3px_0_#0e8a50]",
                  active && "scale-0 border-transparent",
                  !done && !active && "border-dashed border-[#d6c39b] bg-white text-ink-2"
                )}
              >
                {done ? <Check size={16} strokeWidth={4} aria-hidden /> : i + 1}
              </span>
            </span>
          );
        })}
        <span
          className="absolute top-1/2 w-max -translate-x-1/2 -translate-y-1/2 transition-[left] duration-[900ms] ease-[cubic-bezier(0.3,1.35,0.4,1)]"
          style={{ left: `${pct}%` }}
          aria-hidden
        >
          <span key={current} className="animate-hop block rounded-full bg-white p-1 shadow-[0_4px_0_#e8d6b0,0_8px_18px_rgb(255_184_0/0.35)] ring-[3px] ring-sun">
            <Owl size={42} />
          </span>
        </span>
      </div>
      <div className="mt-1 flex justify-between text-caption text-ink-2">
        {steps.map((label, i) => (
          <span key={label} className={clsx("w-14 text-center font-semibold transition-colors", i === current && "font-extrabold text-ocean-ink")}>{label}</span>
        ))}
      </div>
    </div>
  );
}
