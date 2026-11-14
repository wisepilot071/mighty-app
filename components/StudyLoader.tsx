"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import clsx from "clsx";
import { Owl } from "./Owl";

/** Sets the --d (delay) variable the loader animations read. */
const d = (seconds: number) => ({ ["--d" as string]: `${seconds}s` }) as CSSProperties;

function Scene({ children }: { children: ReactNode }) {
  return <div className="relative h-[190px] w-[250px]">{children}</div>;
}

const LAYER = "absolute inset-0 h-full w-full";

function Spark({ x, y, s = 7, c = "#ffb800", delay = 0 }: { x: number; y: number; s?: number; c?: string; delay?: number }) {
  return (
    <path
      d="M0 -1 L0.26 -0.26 L1 0 L0.26 0.26 L0 1 L-0.26 0.26 L-1 0 L-0.26 -0.26 Z"
      transform={`translate(${x} ${y}) scale(${s})`}
      fill={c}
      className="animate-twinkle"
      style={{ ["--t" as string]: "2.2s", ["--d" as string]: `${delay}s`, transformBox: "fill-box", transformOrigin: "center" } as CSSProperties}
    />
  );
}

/* 1 · books stack up and Nesty lands on top */
function BooksScene() {
  return (
    <Scene>
      <svg viewBox="0 0 250 190" className={LAYER} aria-hidden>
        <rect x="34" y="150" width="182" height="12" rx="6" fill="#e2b877" />
        <g className="ld-drop" style={d(0)}>
          <rect x="58" y="128" width="134" height="22" rx="5" fill="#1060c9" />
          <rect x="68" y="136" width="44" height="4" rx="2" fill="#fff" opacity="0.7" />
        </g>
        <g className="ld-drop" style={d(0.35)}>
          <rect x="70" y="106" width="112" height="22" rx="5" fill="#e5455f" />
          <rect x="80" y="114" width="34" height="4" rx="2" fill="#fff" opacity="0.7" />
        </g>
        <g className="ld-drop" style={d(0.7)}>
          <rect x="56" y="84" width="124" height="22" rx="5" fill="#17b26a" />
          <rect x="66" y="92" width="40" height="4" rx="2" fill="#fff" opacity="0.7" />
        </g>
        <g className="ld-drop" style={d(1.05)}>
          <rect x="76" y="64" width="96" height="20" rx="5" fill="#ffb800" />
          <rect x="86" y="71" width="30" height="4" rx="2" fill="#fff" opacity="0.75" />
        </g>
        <Spark x={36} y={58} delay={0.2} />
        <Spark x={214} y={74} s={6} c="#1060c9" delay={0.9} />
        <Spark x={204} y={30} s={8} c="#e5455f" delay={1.4} />
      </svg>
      <div className="ld-drop absolute" style={{ left: 93, top: 4, ...d(1.55) }}>
        <Owl size={64} />
      </div>
    </Scene>
  );
}

/* 2 · a study group around a table */
function Kid({ cx, cy, shirt, skin, hair, delay }: { cx: number; cy: number; shirt: string; skin: string; hair: string; delay: number }) {
  return (
    <g className="ld-bob" style={d(delay)}>
      <rect x={cx - 21} y={cy + 12} width="42" height="52" rx="18" fill={shirt} />
      <circle cx={cx} cy={cy} r="17" fill={skin} />
      <path d={`M${cx - 17} ${cy - 1} a17 17 0 0 1 34 0 q-17 -9 -34 0z`} fill={hair} />
      <circle cx={cx - 6} cy={cy + 2} r="2" fill="#2e3252" />
      <circle cx={cx + 6} cy={cy + 2} r="2" fill="#2e3252" />
      <path d={`M${cx - 5} ${cy + 8} q5 5 10 0`} stroke="#2e3252" strokeWidth="2" fill="none" strokeLinecap="round" />
    </g>
  );
}

function Bubble({ x, y, label, delay }: { x: number; y: number; label: string; delay: number }) {
  return (
    <g className="ld-bubble" style={d(delay)}>
      <rect x={x} y={y} width="28" height="24" rx="9" fill="#fff" stroke="#ffb800" strokeWidth="2.5" />
      <text x={x + 14} y={y + 17} fontSize="15" fontWeight="800" textAnchor="middle" fill="#1060c9">
        {label}
      </text>
    </g>
  );
}

function TableScene() {
  return (
    <Scene>
      <svg viewBox="0 0 250 190" className={LAYER} aria-hidden>
        <ellipse cx="125" cy="168" rx="98" ry="11" fill="#2e3252" opacity="0.07" />
        <Kid cx={58} cy={92} shirt="#1060c9" skin="#f4c7a1" hair="#5b3a29" delay={0} />
        <Kid cx={125} cy={72} shirt="#17b26a" skin="#c98a5b" hair="#2e2a2a" delay={0.4} />
        <Kid cx={192} cy={92} shirt="#e5455f" skin="#8d5a3b" hair="#1d1a1a" delay={0.8} />
      </svg>
      <svg viewBox="0 0 250 190" className={LAYER} aria-hidden>
        <rect x="116" y="142" width="18" height="30" rx="4" fill="#b98545" />
        <path d="M32 124 v8 a93 26 0 0 0 186 0 v-8 z" fill="#e0a850" />
        <ellipse cx="125" cy="124" rx="93" ry="26" fill="#f7d58a" stroke="#e0a850" strokeWidth="3" />
        <path d="M125 126 C112 120 98 120 88 123 V110 C98 107 112 107 125 113 Z" fill="#fff" stroke="#1060c9" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M125 126 C138 120 152 120 162 123 V110 C152 107 138 107 125 113 Z" fill="#fff6e8" stroke="#1060c9" strokeWidth="2.5" strokeLinejoin="round" />
        <rect x="176" y="108" width="14" height="17" rx="3" fill="#e5455f" />
        <path d="M180 108 l-2 -9 M185 108 l2 -10" stroke="#ffb800" strokeWidth="2.5" strokeLinecap="round" />
        <Bubble x={26} y={44} label="?" delay={0} />
        <Bubble x={140} y={22} label="!" delay={1.1} />
        <Bubble x={196} y={50} label="✓" delay={2.2} />
      </svg>
      <div className="absolute" style={{ left: 64, top: 112 }}>
        <span className="ld-bob block" style={d(0.2)}>
          <Owl size={42} />
        </span>
      </div>
    </Scene>
  );
}

/* 3 · Nesty studying at a desk under a lamp */
function DeskScene() {
  return (
    <Scene>
      <svg viewBox="0 0 250 190" className={LAYER} aria-hidden>
        <circle cx="125" cy="98" r="86" fill="#fff3d6" />
        <ellipse cx="82" cy="118" rx="44" ry="30" fill="#ffe08a" className="ld-glow" />
        <path d="M50 146 V104 L74 90" stroke="#8a5a35" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <path d="M62 80 l24 10 l-10 15 l-24 -10 z" fill="#ffb800" />
        <rect x="38" y="144" width="24" height="6" rx="3" fill="#8a5a35" />
        <Spark x={206} y={40} delay={0.3} />
        <Spark x={34} y={50} s={6} c="#e5455f" delay={1} />
      </svg>
      <div className="absolute" style={{ left: 83, top: 56 }}>
        <span className="ld-bob block" style={d(0)}>
          <Owl size={84} />
        </span>
      </div>
      <svg viewBox="0 0 250 190" className={LAYER} aria-hidden>
        <rect x="28" y="138" width="194" height="12" rx="6" fill="#c58b5a" />
        <rect x="44" y="150" width="9" height="32" rx="3" fill="#a8703f" />
        <rect x="197" y="150" width="9" height="32" rx="3" fill="#a8703f" />
        <path d="M125 138 C110 130 92 130 80 134 V110 C92 106 110 106 125 114 Z" fill="#fff" stroke="#1060c9" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M125 138 C140 130 158 130 170 134 V110 C158 106 140 106 125 114 Z" fill="#fff6e8" stroke="#1060c9" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M89 119 H116 M89 125 H112" stroke="#9db8e0" strokeWidth="2" strokeLinecap="round" />
        <path d="M134 119 H160" stroke="#17b26a" strokeWidth="2.5" strokeLinecap="round" className="ld-draw" style={{ ["--len" as string]: "26", ["--d" as string]: "0.3s", ["--t" as string]: "0.8s" } as CSSProperties} />
        <path d="M134 125 H154" stroke="#17b26a" strokeWidth="2.5" strokeLinecap="round" className="ld-draw" style={{ ["--len" as string]: "20", ["--d" as string]: "1.1s", ["--t" as string]: "0.8s" } as CSSProperties} />
        <path d="M125 138 C140 130 158 130 170 134 V110 C158 106 140 106 125 114 Z" fill="#fff6e8" stroke="#1060c9" strokeWidth="2.5" strokeLinejoin="round" className="ld-flip" />
        <g className="ld-write">
          <g transform="translate(140 112) rotate(38)">
            <rect x="-3" y="-24" width="6" height="22" rx="1.5" fill="#ffb800" />
            <rect x="-3" y="-24" width="6" height="5" rx="1.5" fill="#e5455f" />
            <path d="M-3 -2 L3 -2 L0 6 Z" fill="#f0c9a0" />
          </g>
        </g>
        <g className="ld-bubble" style={d(1.4)}>
          <circle cx="125" cy="26" r="11" fill="#ffd43b" />
          <rect x="120" y="36" width="10" height="6" rx="2" fill="#9aa0b8" />
          <path d="M125 8 v-4 M108 14 l-3 -3 M142 14 l3 -3 M104 28 h-5 M146 28 h5" stroke="#ffb800" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      </svg>
    </Scene>
  );
}

/* 4 · the timetable gets checked off */
function CalendarScene() {
  const ticks = [
    { c: 0, r: 0 }, { c: 2, r: 0 }, { c: 4, r: 0 },
    { c: 1, r: 1 }, { c: 3, r: 1 },
    { c: 0, r: 2 }, { c: 2, r: 2 },
  ];
  return (
    <Scene>
      <svg viewBox="0 0 250 190" className={LAYER} aria-hidden>
        <rect x="46" y="36" width="158" height="128" rx="18" fill="#fff" stroke="#1060c9" strokeWidth="3" />
        <path d="M46 62 v-8 a18 18 0 0 1 18 -18 h122 a18 18 0 0 1 18 18 v8 z" fill="#1060c9" />
        <rect x="80" y="26" width="9" height="20" rx="4.5" fill="#ffb800" />
        <rect x="161" y="26" width="9" height="20" rx="4.5" fill="#ffb800" />
        {Array.from({ length: 15 }).map((_, i) => {
          const c = i % 5;
          const r = Math.floor(i / 5);
          return <circle key={i} cx={72 + c * 27} cy={88 + r * 28} r="9" fill="#eef3fb" />;
        })}
        {ticks.map((t, i) => {
          const x = 72 + t.c * 27;
          const y = 88 + t.r * 28;
          return (
            <g key={i}>
              <circle cx={x} cy={y} r="9" fill="#d5f3e3" className="ld-pop" style={d(0.3 + i * 0.32)} />
              <path d={`M${x - 4.5} ${y} l3.6 4.2 l6.2 -8.4`} stroke="#17b26a" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" className="ld-draw" style={{ ["--len" as string]: "22", ["--d" as string]: `${0.4 + i * 0.32}s`, ["--t" as string]: "0.35s" } as CSSProperties} />
            </g>
          );
        })}
        <g>
          <circle cx="206" cy="46" r="19" fill="#ffb800" stroke="#fff" strokeWidth="3" />
          <g className="ld-spin" style={{ ["--o" as string]: "206px 46px" } as CSSProperties}>
            <path d="M206 46 V34" stroke="#2e3252" strokeWidth="3" strokeLinecap="round" />
          </g>
          <path d="M206 46 L214 50" stroke="#2e3252" strokeWidth="3" strokeLinecap="round" />
        </g>
        <Spark x={26} y={64} delay={0.1} />
        <Spark x={30} y={140} s={6} c="#17b26a" delay={0.8} />
      </svg>
      <div className="absolute" style={{ left: 178, top: 128 }}>
        <span className="ld-bob block" style={d(0.3)}>
          <Owl size={54} />
        </span>
      </div>
    </Scene>
  );
}

/* 5 · an arrow finds the bullseye: your focus subjects */
function FocusScene() {
  return (
    <Scene>
      <svg viewBox="0 0 250 190" className={LAYER} aria-hidden>
        <ellipse cx="125" cy="170" rx="70" ry="9" fill="#2e3252" opacity="0.07" />
        <circle cx="125" cy="92" r="66" fill="#1060c9" />
        <circle cx="125" cy="92" r="52" fill="#fff" />
        <circle cx="125" cy="92" r="39" fill="#e5455f" />
        <circle cx="125" cy="92" r="25" fill="#fff" />
        <circle cx="125" cy="92" r="11" fill="#ffb800" />
        <g className="ld-arrow">
          <path d="M125 92 L196 28" stroke="#8a5a35" strokeWidth="5" strokeLinecap="round" />
          <path d="M196 28 l-5 -14 l-9 9 z M184 40 l-4 -12 l-9 8 z" fill="#17b26a" />
        </g>
        <g className="ld-hit">
          <Spark x={125} y={92} s={22} c="#fff3b0" />
        </g>
        <Spark x={40} y={50} delay={0.2} />
        <Spark x={214} y={120} s={6} c="#17b26a" delay={1} />
      </svg>
      <div className="absolute" style={{ left: 4, top: 120 }}>
        <span className="ld-bob block" style={d(0.5)}>
          <Owl size={56} />
        </span>
      </div>
    </Scene>
  );
}

const SCENES = [BooksScene, TableScene, DeskScene, CalendarScene, FocusScene];

const DEFAULT_MESSAGES = [
  "Stacking up your books",
  "Pulling up chairs for your study group",
  "Hitting the books",
  "Checking your timetable",
  "Lining up your focus subjects",
];

/**
 * A friendly wait screen: a little animated study scene (books, a study group, Nesty at a desk, a timetable,
 * a bullseye) that changes every couple of seconds, a matching message, and a progress bar that keeps moving.
 */
export function StudyLoader({ messages = DEFAULT_MESSAGES, title, compact = false, className }: { messages?: string[]; title?: string; compact?: boolean; className?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % SCENES.length), 2600);
    return () => window.clearInterval(id);
  }, []);
  const SceneNow = SCENES[i];
  const message = messages[i % messages.length];

  return (
    <div className={clsx("flex flex-col items-center text-center", className)} role="status" aria-live="polite">
      {title && <p className="mb-4 text-h1 font-extrabold text-ocean-ink" style={{ fontFamily: "var(--font-display)" }}>{title}</p>}
      <div key={i} className={clsx("animate-pop rounded-[36px] border-[3px] border-sun bg-white p-3 shadow-[0_14px_36px_rgb(255_184_0/0.2),0_3px_0_rgb(255_184_0/0.4)]", compact && "origin-top scale-[0.82]")}>
        <div className="overflow-hidden rounded-[26px] bg-gradient-to-b from-[#fff9e6] to-[#eaf4ff]">
          <SceneNow />
        </div>
      </div>
      <p key={`m${i}`} className="animate-rise mt-5 min-h-7 text-h3 font-extrabold text-ocean-ink" style={{ fontFamily: "var(--font-display)" }}>
        {message}
        <span aria-hidden className="inline-flex w-6 justify-start">
          {[0, 1, 2].map((n) => (
            <span key={n} className="animate-bob" style={{ animationDelay: `${n * 0.18}s` }}>.</span>
          ))}
        </span>
      </p>
      <div className="ld-shine relative mt-4 h-3.5 w-64 overflow-hidden rounded-full border-2 border-[#f0e2c6] bg-white/80">
        <span className="ld-fill block h-full rounded-full bg-gradient-to-r from-leaf via-sun to-ocean" />
      </div>
      <div className="mt-4 flex items-center gap-2" aria-hidden>
        {SCENES.map((_, n) => (
          <span key={n} className={clsx("h-2.5 rounded-full transition-all duration-500", n === i ? "w-7 bg-ocean" : "w-2.5 bg-[#ecdcb8]")} />
        ))}
      </div>
    </div>
  );
}
