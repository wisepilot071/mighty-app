"use client";

import { formatHHMMForDisplay, toHHMM } from "@/lib/time";
import { Owl } from "../Owl";

export const DAY_MIN = 6 * 60; // 06:00
export const DAY_MAX = 24 * 60; // midnight
const SPAN = DAY_MAX - DAY_MIN;
const pct = (m: number) => Math.max(0, Math.min(100, ((m - DAY_MIN) / SPAN) * 100));
const pos = (m: number) => `${pct(m)}%`;

/** Where each moment of the day sits along the strip: 6a = 0%, 12p = 33%, 6p = 67%, 12a = 100%. */
const at = (x: number, style: React.CSSProperties = {}): React.CSSProperties => ({ left: `${x}%`, ...style });

/** Tree colours follow the light: fresh green by day, olive at sunset, deep teal at night. */
const treeColor = (x: number) => (x < 55 ? "#2f9e5a" : x < 70 ? "#78903c" : x < 82 ? "#3e6b5f" : "#1f4d5a");

function Tree({ x, h, kind }: { x: number; h: number; kind: "pine" | "round" }) {
  const c = treeColor(x);
  return (
    <svg aria-hidden viewBox="0 0 24 32" height={h} width={(h * 24) / 32} className="absolute -translate-x-1/2" style={at(x, { bottom: 5 })}>
      <rect x="10.5" y="25" width="3" height="7" rx="1" fill="#7a4b2a" />
      {kind === "pine" ? <path d="M12 1 L19.5 14 H15.5 L22 25 H2 L8.5 14 H4.5 Z" fill={c} /> : (
        <>
          <circle cx="12" cy="11" r="9" fill={c} />
          <circle cx="6.5" cy="17" r="6" fill={c} />
          <circle cx="17.5" cy="17" r="6" fill={c} />
        </>
      )}
    </svg>
  );
}

function Cloud({ x, y, w, tint = "#ffffff" }: { x: number; y: number; w: number; tint?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 40 16" width={w} height={(w * 16) / 40} className="animate-float absolute -translate-x-1/2" style={at(x, { top: y })}>
      <path d="M7 15 a6 6 0 0 1 1.5-11.8 a8.5 8.5 0 0 1 16-1.2 a7 7 0 0 1 10.5 8 a4.5 4.5 0 0 1 -1 5 Z" fill={tint} opacity="0.96" />
    </svg>
  );
}

const STARS = [
  { x: 79, y: 14, s: 3 }, { x: 84, y: 40, s: 2.4 }, { x: 87, y: 10, s: 3.2 }, { x: 93, y: 34, s: 2.6 }, { x: 96, y: 14, s: 2.2 }, { x: 81, y: 52, s: 2 }, { x: 90, y: 54, s: 2.4 },
];

function Landscape() {
  return (
    <>
      {/* the sky: sunrise, morning, midday, golden hour, dusk, night */}
      <span aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(90deg,#ffd9a0 0%,#ffe6a8 7%,#cfe8ff 17%,#9fd0ff 34%,#8cc4ff 52%,#ffd1a0 62%,#ff9f6e 70%,#b88bd0 79%,#5a5aa8 88%,#2a3270 100%)" }} />
      {/* stars */}
      {STARS.map((s, i) => (
        <span key={i} aria-hidden className="animate-twinkle absolute rounded-full bg-white" style={{ left: `${s.x}%`, top: s.y, width: s.s, height: s.s, ["--t" as string]: `${2.2 + (i % 3)}s`, ["--d" as string]: `${i * 0.4}s` }} />
      ))}
      {/* the sun at sunrise, midday and sunset, and the moon */}
      <span aria-hidden className="absolute size-7 -translate-x-1/2 rounded-full bg-[#ffc83d] shadow-[0_0_18px_#ffe28a]" style={at(5, { bottom: 18 })} />
      <span aria-hidden className="absolute size-7 -translate-x-1/2 rounded-full bg-[#ffd43b] shadow-[0_0_20px_#fff1a0]" style={at(34, { top: 8 })} />
      <span aria-hidden className="absolute size-9 -translate-x-1/2 rounded-full bg-[#ff7a3d] shadow-[0_0_24px_#ffb27a]" style={at(67, { bottom: 18 })} />
      <svg aria-hidden viewBox="0 0 32 32" width="26" height="26" className="absolute -translate-x-1/2 drop-shadow-[0_0_8px_#fff3b0]" style={at(92, { top: 8 })}>
        <path d="M20 3 a13 13 0 1 0 9 19 a10.5 10.5 0 0 1 -9 -19z" fill="#fff3b0" />
      </svg>
      {/* clouds */}
      <Cloud x={20} y={10} w={38} />
      <Cloud x={46} y={22} w={30} />
      <Cloud x={58} y={8} w={30} tint="#ffe0cc" />
      <Cloud x={72} y={20} w={26} tint="#f3c8d8" />
      {/* mountains with snowy tops */}
      <svg aria-hidden viewBox="0 0 100 40" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[62%] w-full">
        <defs>
          <linearGradient id="dt-mtn" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#a9c8e6" /><stop offset="0.3" stopColor="#8db6de" /><stop offset="0.55" stopColor="#b7c4e2" /><stop offset="0.67" stopColor="#e3a48e" /><stop offset="0.78" stopColor="#8a7bb8" /><stop offset="0.9" stopColor="#434f8c" /><stop offset="1" stopColor="#333c78" />
          </linearGradient>
        </defs>
        <path d="M0 40 V27 L8 15 L14 23 L25 6 L34 22 L41 16 L51 27 L59 12 L69 25 L77 9 L87 23 L94 15 L100 25 V40 Z" fill="url(#dt-mtn)" />
        <path d="M25 6 L21 13 L23.5 12 L25 14.5 L26.5 12 L29 13 Z M77 9 L73.5 15 L75.5 14 L77 16 L78.5 14 L80.5 15 Z M59 12 L56 17 L58 16 L59 18 L60.5 16 L62 17 Z" fill="#fff" opacity="0.92" />
      </svg>
      {/* rolling hills */}
      <svg aria-hidden viewBox="0 0 100 40" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[38%] w-full">
        <defs>
          <linearGradient id="dt-hill" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#92dc8c" /><stop offset="0.3" stopColor="#6fca7a" /><stop offset="0.55" stopColor="#84c262" /><stop offset="0.67" stopColor="#bdb45a" /><stop offset="0.78" stopColor="#4f8070" /><stop offset="0.9" stopColor="#285761" /><stop offset="1" stopColor="#1d4650" />
          </linearGradient>
        </defs>
        <path d="M0 40 V28 C9 20 20 22 31 28 C43 35 53 20 66 23 C79 26 89 33 100 26 V40 Z" fill="url(#dt-hill)" />
      </svg>
      {/* trees */}
      <Tree x={11} h={26} kind="pine" />
      <Tree x={15} h={20} kind="round" />
      <Tree x={27} h={24} kind="pine" />
      <Tree x={44} h={20} kind="round" />
      <Tree x={57} h={26} kind="pine" />
      <Tree x={75} h={22} kind="pine" />
      <Tree x={86} h={26} kind="pine" />
      <Tree x={95} h={20} kind="round" />
    </>
  );
}

function Books() {
  return (
    <svg aria-hidden viewBox="0 0 32 24" width="34" height="26">
      <rect x="2" y="16" width="28" height="7" rx="2" fill="#1060c9" />
      <rect x="5" y="9" width="24" height="7" rx="2" fill="#e5455f" />
      <rect x="3" y="2" width="26" height="7" rx="2" fill="#17b26a" />
      <rect x="5" y="19" width="10" height="1.6" rx="0.8" fill="#fff" opacity="0.7" />
    </svg>
  );
}

function OpenBook() {
  return (
    <svg aria-hidden viewBox="0 0 40 28" width="38" height="27" className="drop-shadow-[0_3px_0_rgb(0_0_0/0.18)]">
      <path d="M20 6 C14 2 7 2 2 4 V24 C7 22 14 22 20 26 Z" fill="#fff" stroke="#1060c9" strokeWidth="2" strokeLinejoin="round" />
      <path d="M20 6 C26 2 33 2 38 4 V24 C33 22 26 22 20 26 Z" fill="#fff6e8" stroke="#1060c9" strokeWidth="2" strokeLinejoin="round" />
      <path d="M7 9 H16 M7 13 H16 M7 17 H16 M24 9 H33 M24 13 H33 M24 17 H33" stroke="#9db8e0" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const PHASES: { x?: number; right?: number; label: string; dark?: boolean }[] = [
  { x: 1.5, label: "Sunrise" },
  { x: 27, label: "Midday" },
  { x: 60, label: "Sunset" },
  { right: 6, label: "Night", dark: true },
];

/**
 * A whole day as a little landscape: sunrise over the mountains, a bright day with clouds and trees, a golden sunset,
 * then night with a moon and stars. Your study window is outlined in blue with Nesty on a stack of books at its start,
 * the hours outside it are gently shaded, and a break shows as a green pill with a cup.
 */
export function DayTrack({ start, end, breakStart, breakEnd }: { start: number; end: number; breakStart?: number; breakEnd?: number }) {
  const hasBreak = breakStart !== undefined && breakEnd !== undefined && breakEnd > breakStart;
  const text = `Study window ${formatHHMMForDisplay(toHHMM(start))} to ${formatHHMMForDisplay(toHHMM(end))}${hasBreak ? `, break ${formatHHMMForDisplay(toHHMM(breakStart!))} to ${formatHHMMForDisplay(toHHMM(breakEnd!))}` : ""}`;
  const mid = (pct(start) + pct(end)) / 2;
  const wide = pct(end) - pct(start) > 20;
  return (
    <div role="img" aria-label={text} className="relative h-32 overflow-hidden rounded-[26px] border-[3px] border-[#ecdcb8] bg-white shadow-[0_4px_0_#ecdcb8]">
      <Landscape />

      {/* outside the window is gently shaded */}
      <span aria-hidden className="absolute inset-y-0 left-0 bg-[#2e3252]/22 backdrop-saturate-75 transition-[width] duration-300" style={{ width: pos(start) }} />
      <span aria-hidden className="absolute inset-y-0 right-0 bg-[#2e3252]/22 backdrop-saturate-75 transition-[width] duration-300" style={{ width: `calc(100% - ${pos(end)})` }} />

      {/* the window */}
      <span aria-hidden className="absolute inset-y-0 rounded-2xl border-[4px] border-ocean shadow-[0_0_0_3px_rgb(255_255_255/0.95),0_6px_16px_rgb(16_96_201/0.3)] transition-[left,width] duration-300" style={{ left: pos(start), width: `calc(${pos(end)} - ${pos(start)})` }} />

      {/* an open book in the middle of a roomy window */}
      {!hasBreak && wide && (
        <span aria-hidden className="absolute top-3 -translate-x-1/2 transition-[left] duration-300" style={{ left: `${mid}%` }}>
          <OpenBook />
        </span>
      )}

      {/* the break */}
      {hasBreak && (
        <span aria-hidden className="absolute inset-y-6 flex items-center justify-center rounded-full bg-leaf text-lg shadow-[0_3px_0_#0e8a50] ring-2 ring-white transition-[left,width] duration-300" style={{ left: pos(breakStart!), width: `calc(${pos(breakEnd!)} - ${pos(breakStart!)})`, minWidth: "2rem" }}>
          <span className="animate-wobble">☕</span>
        </span>
      )}

      {/* Nesty on a stack of books marks where study starts */}
      <span aria-hidden className="absolute bottom-4 z-10 -translate-x-1/2 transition-[left] duration-300" style={{ left: pos(start) }}>
        <span className="relative block">
          <span className="absolute -top-5 left-1/2 -translate-x-1/2"><Owl size={26} /></span>
          <Books />
        </span>
      </span>

      {/* phase names */}
      {PHASES.map((p) => (
          <span key={p.label} aria-hidden className={`absolute top-1.5 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${p.dark ? "bg-white/20 text-white" : "bg-white/60 text-ink"}`} style={p.right !== undefined ? { right: p.right } : { left: `${p.x}%` }}>
            {p.label}
          </span>
      ))}

      {/* clock labels */}
      {["6a", "12p", "6p", "12a"].map((l, i) => (
        <span key={l} aria-hidden className="absolute bottom-1 rounded-full bg-white/85 px-1.5 text-meta font-extrabold text-ink" style={{ left: `${i * 33.333}%`, transform: i === 3 ? "translateX(-110%)" : i === 0 ? "translateX(6px)" : "translateX(-50%)" }}>{l}</span>
      ))}
    </div>
  );
}
