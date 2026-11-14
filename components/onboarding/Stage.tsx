import type { ReactNode } from "react";

const BLOBS = [
  { c: "#ffe08a", x: "-10%", y: "-12%", s: "34rem", t: "21s" },
  { c: "#fad2d6", x: "64%", y: "-14%", s: "30rem", t: "25s" },
  { c: "#cbebdc", x: "68%", y: "56%", s: "36rem", t: "29s" },
  { c: "#cfe3fa", x: "-14%", y: "60%", s: "30rem", t: "23s" },
];

// Small confetti-like shapes scattered around, in the brand colours. Fixed positions, so server and browser agree.
const SHAPES: { x: number; y: number; k: "star" | "dot" | "plus"; c: string; s: number; d: number }[] = [
  { x: 6, y: 14, k: "star", c: "#ffb800", s: 22, d: 0 },
  { x: 91, y: 10, k: "dot", c: "#1060c9", s: 12, d: 1.2 },
  { x: 14, y: 78, k: "plus", c: "#17b26a", s: 20, d: 0.6 },
  { x: 86, y: 70, k: "star", c: "#e5455f", s: 18, d: 1.8 },
  { x: 47, y: 6, k: "dot", c: "#ffb800", s: 10, d: 2.4 },
  { x: 95, y: 40, k: "plus", c: "#1060c9", s: 16, d: 0.3 },
  { x: 3, y: 46, k: "dot", c: "#e5455f", s: 11, d: 1.5 },
  { x: 60, y: 92, k: "star", c: "#17b26a", s: 18, d: 2.1 },
];

function Shape({ k, c, s }: { k: "star" | "dot" | "plus"; c: string; s: number }) {
  if (k === "dot") return <span className="block rounded-full" style={{ width: s, height: s, background: c }} />;
  if (k === "plus")
    return (
      <svg width={s} height={s} viewBox="0 0 20 20" aria-hidden>
        <path d="M10 2v16M2 10h16" stroke={c} strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 2l2.9 6.6 7.1.7-5.4 4.8 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7z" fill={c} />
    </svg>
  );
}

/** A warm cream "stage" with soft pastel blobs and drifting confetti, used behind login and setup. */
export function Stage({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-clip bg-cream text-ink">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {BLOBS.map((b, i) => (
          <span
            key={i}
            className="animate-blob absolute rounded-full opacity-70 blur-[70px]"
            style={{ background: b.c, left: b.x, top: b.y, width: b.s, height: b.s, ["--t" as string]: b.t, animationDelay: `${-i * 4}s` }}
          />
        ))}
        <span className="absolute inset-0 opacity-60" style={{ backgroundImage: "radial-gradient(#e8d6b0 1.3px, transparent 1.3px)", backgroundSize: "26px 26px" }} />
        {SHAPES.map((s, i) => (
          <span key={i} className="animate-float absolute opacity-80" style={{ left: `${s.x}%`, top: `${s.y}%`, animationDelay: `${-s.d}s` }}>
            <Shape k={s.k} c={s.c} s={s.s} />
          </span>
        ))}
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
