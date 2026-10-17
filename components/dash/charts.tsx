"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { Star } from "lucide-react";
import clsx from "clsx";
import { formatMinutes } from "@/lib/time";

/** True one frame after mount, so CSS transitions have a "before" state to animate from. */
function useDrawn() {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return drawn;
}

/* ── Donut ring ─────────────────────────────────────────── */
export function Ring({
  segments,
  size = 160,
  thickness = 16,
  children,
  label,
}: {
  segments: { value: number; color: string; label: string }[];
  size?: number;
  thickness?: number;
  children?: ReactNode;
  label: string;
}) {
  const drawn = useDrawn();
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const lens = segments.map((s) => (s.value / total) * c);
  const starts = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${segments.map((s) => `${s.label} ${s.value}`).join(", ")}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.12} strokeWidth={thickness} />
        {segments.map((s, i) => {
          const len = lens[i];
          const gap = segments.length > 1 && len > 6 ? 5 : 0;
          return (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={thickness}
              strokeLinecap="round"
              strokeDasharray={`${drawn ? Math.max(0, len - gap) : 0} ${c}`}
              strokeDashoffset={-starts[i]}
              style={{ transition: `stroke-dasharray 1s cubic-bezier(0.2,0.8,0.3,1) ${i * 150}ms` }}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

/* ── Weekly bars (ref: highlighted bar with a star) ─────── */
export function WeekBars({ days }: { days: { date: string; label: string; minutes: number; isToday: boolean }[] }) {
  const max = Math.max(60, ...days.map((d) => d.minutes));
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div>
      <div className="flex h-40 items-end gap-2.5 sm:gap-3" role="list" aria-label="Study minutes per day, last 7 days">
        {days.map((d, i) => {
          const h = d.minutes === 0 ? 6 : Math.max(10, (d.minutes / max) * 100);
          return (
            <div
              key={d.date}
              role="listitem"
              aria-label={`${d.label}: ${formatMinutes(d.minutes)}`}
              className="relative flex h-full flex-1 flex-col items-center justify-end"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
            >
              {(hover === i || d.isToday) && d.minutes > 0 && (
                <span className="animate-pop absolute -top-1 z-10 -translate-y-full whitespace-nowrap rounded-full bg-fg px-2 py-0.5 text-meta text-bg">
                  {formatMinutes(d.minutes)}
                </span>
              )}
              {d.isToday && d.minutes > 0 && <Star size={12} className="absolute -top-0.5 z-10 -translate-y-[1.6rem] fill-warning text-warning" aria-hidden />}
              <div
                className={clsx("bar-grow w-full rounded-full", d.isToday ? "bg-gradient-to-t from-[var(--hero-from)] to-[var(--hero-to)] shadow-[0_6px_16px_rgb(240_86_143/0.35)]" : d.minutes > 0 ? "bg-fg-3/45" : "bg-sunken")}
                style={{ height: `${h}%`, ["--d" as string]: `${i * 70}ms` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2.5 sm:gap-3">
        {days.map((d) => (
          <span key={d.date} className={clsx("flex-1 text-center text-caption", d.isToday ? "font-semibold text-fg" : "text-fg-3")}>{d.label}</span>
        ))}
      </div>
    </div>
  );
}

/* ── Sparkline that draws itself ────────────────────────── */
export function Sparkline({ values, width = 320, height = 64, stroke = "#fff" }: { values: number[]; width?: number; height?: number; stroke?: string }) {
  const drawn = useDrawn();
  const id = useId();
  const max = Math.max(1, ...values);
  const pad = 6;
  const pts = values.map((v, i) => [pad + (i / Math.max(1, values.length - 1)) * (width - pad * 2), height - pad - (v / max) * (height - pad * 2)] as const);
  const d = pts.reduce((acc, [x, y], i) => {
    if (i === 0) return `M ${x} ${y}`;
    const [px, py] = pts[i - 1];
    const cx = (px + x) / 2;
    return `${acc} C ${cx} ${py}, ${cx} ${y}, ${x} ${y}`;
  }, "");
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-16 w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="1" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L ${last[0]} ${height} L ${pts[0][0]} ${height} Z`} fill={`url(#${id}-fill)`} style={{ opacity: drawn ? 1 : 0, transition: "opacity 1s 0.5s" }} />
      <path d={d} fill="none" stroke={stroke} strokeWidth={3} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={drawn ? 0 : 1} style={{ transition: "stroke-dashoffset 1.4s cubic-bezier(0.3,0.7,0.2,1)" }} />
      <circle cx={last[0]} cy={last[1]} r={5} fill={stroke} style={{ opacity: drawn ? 1 : 0, transition: "opacity 0.3s 1.2s" }} />
    </svg>
  );
}

/* ── Radar (ref: peach polygon on a dark card) ──────────── */
export function Radar({ axes, size = 260 }: { axes: { label: string; value: number; detail: string }[]; size?: number }) {
  const drawn = useDrawn();
  const id = useId();
  const n = axes.length;
  const c = size / 2;
  const R = size / 2 - 38;
  const point = (i: number, v: number) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [c + Math.cos(a) * R * (v / 100), c + Math.sin(a) * R * (v / 100)] as const;
  };
  const ring = (v: number) => axes.map((_, i) => point(i, v).join(",")).join(" ");
  const poly = axes.map((a, i) => point(i, a.value).join(",")).join(" ");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto w-full max-w-[17rem]" role="img" aria-label={`Subject strength: ${axes.map((a) => `${a.label} ${Math.round(a.value)} percent`).join(", ")}`}>
      <defs>
        <linearGradient id={`${id}-g`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#ffb48a" />
          <stop offset="1" stopColor="#f0568f" />
        </linearGradient>
      </defs>
      {[25, 50, 75, 100].map((v) => <polygon key={v} points={ring(v)} fill="none" stroke="#fff" strokeOpacity={v === 100 ? 0.3 : 0.14} />)}
      {axes.map((_, i) => { const [x, y] = point(i, 100); return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#fff" strokeOpacity={0.12} />; })}
      <g style={{ transformOrigin: `${c}px ${c}px`, transform: drawn ? "scale(1)" : "scale(0.05)", opacity: drawn ? 1 : 0, transition: "transform 1s cubic-bezier(0.2,1.2,0.3,1), opacity 0.4s" }}>
        <polygon points={poly} fill={`url(#${id}-g)`} fillOpacity={0.8} stroke="#ffd0b5" strokeWidth={2} strokeLinejoin="round" />
        {axes.map((a, i) => { const [x, y] = point(i, a.value); return <circle key={i} cx={x} cy={y} r={4} fill="#fff"><title>{a.detail}</title></circle>; })}
      </g>
      {axes.map((a, i) => {
        const [x, y] = point(i, 124);
        return <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize="11" fill="#fff" fillOpacity={0.85}>{a.label}</text>;
      })}
    </svg>
  );
}
