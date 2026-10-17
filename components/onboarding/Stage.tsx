"use client";

import { useRef, type ReactNode } from "react";

// Deterministic "random" so server and client render the exact same stars.
const STARS = (() => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 46 }, () => ({
    x: rnd() * 100,
    y: rnd() * 100,
    s: 1 + rnd() * 2.6,
    t: 2 + rnd() * 3.5,
    d: rnd() * 4,
  }));
})();

const BLOBS = [
  { c: "#4fd8a8", x: "-8%", y: "-10%", s: "34rem", t: "19s" },
  { c: "#f0568f", x: "62%", y: "-14%", s: "30rem", t: "23s" },
  { c: "#a98be0", x: "70%", y: "58%", s: "36rem", t: "27s" },
  { c: "#ff8a5b", x: "-12%", y: "62%", s: "28rem", t: "21s" },
];

/** Full-screen night-sky stage. The spotlight follows the pointer without re-rendering React. */
export function Stage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={ref}
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
      }}
      className="relative min-h-screen overflow-clip bg-[#0b0f1a] text-white"
      style={{ ["--mx" as string]: "50%", ["--my" as string]: "35%" }}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {BLOBS.map((b, i) => (
          <span
            key={i}
            className="animate-blob absolute rounded-full opacity-30 blur-[90px]"
            style={{ background: b.c, left: b.x, top: b.y, width: b.s, height: b.s, ["--t" as string]: b.t, animationDelay: `${-i * 4}s` }}
          />
        ))}
        {STARS.map((s, i) => (
          <span
            key={i}
            className="animate-twinkle absolute rounded-full bg-white"
            style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, ["--t" as string]: `${s.t}s`, ["--d" as string]: `${s.d}s` }}
          />
        ))}
        <span className="absolute inset-0" style={{ background: "radial-gradient(34rem circle at var(--mx) var(--my), rgb(79 216 168 / 0.16), transparent 60%)" }} />
        <span className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
