"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import clsx from "clsx";

/** A winding-free "level map": the mascot rides along the track as you complete each step. */
export function Journey({ steps, current }: { steps: string[]; current: number }) {
  const pct = (current / (steps.length - 1)) * 100;
  return (
    <div className="relative mx-auto w-full max-w-xl px-6 pt-6" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={current + 1} aria-label={`Step ${current + 1} of ${steps.length}: ${steps[current]}`}>
      <div className="relative h-14">
        <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-white/10" />
        <span
          className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-gradient-to-r from-[#4fd8a8] via-[#ffd24d] to-[#f0568f] transition-[width] duration-[900ms] ease-[cubic-bezier(0.3,1.2,0.4,1)]"
          style={{ width: `${pct}%` }}
        />
        {steps.map((label, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <span key={label} className="absolute top-1/2 w-max -translate-x-1/2 -translate-y-1/2" style={{ left: `${(i / (steps.length - 1)) * 100}%` }}>
              <span
                className={clsx(
                  "flex size-7 items-center justify-center rounded-full border-2 text-caption font-semibold transition-all duration-500",
                  done && "scale-100 border-[#4fd8a8] bg-[#4fd8a8] text-[#04231a]",
                  active && "scale-0 border-transparent",
                  !done && !active && "border-white/25 bg-[#0b0f1a] text-white/50"
                )}
              >
                {done ? <Check size={14} strokeWidth={3} aria-hidden /> : i + 1}
              </span>
            </span>
          );
        })}
        <span
          className="absolute top-1/2 w-max -translate-x-1/2 -translate-y-1/2 transition-[left] duration-[900ms] ease-[cubic-bezier(0.3,1.35,0.4,1)]"
          style={{ left: `${pct}%` }}
          aria-hidden
        >
          <span key={current} className="animate-hop block">
            <Image src="/logo.jpg" alt="" width={44} height={44} className="size-11 rounded-full ring-[3px] ring-[#ffe14d] shadow-[0_0_22px_rgb(255_225_77/0.55)]" />
          </span>
        </span>
      </div>
      <div className="mt-1 flex justify-between text-caption text-white/45">
        {steps.map((label, i) => (
          <span key={label} className={clsx("w-14 text-center transition-colors", i === current && "font-medium text-white")}>{label}</span>
        ))}
      </div>
    </div>
  );
}
