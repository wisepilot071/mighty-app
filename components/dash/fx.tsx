"use client";

import { useLayoutEffect, useRef } from "react";
import { formatMinutes } from "@/lib/time";

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const COLORS = ["#4fd8a8", "#ff8a5b", "#f0568f", "#ffd24d", "#a98be0", "#6cc4ff"];
const EMOJI = ["⭐", "✨", "🎉", "💪", "🔥"];

/** Fires a burst of confetti from a screen position. Skips entirely when the user prefers reduced motion. */
export function celebrate(origin?: { x: number; y: number } | HTMLElement | null, opts: { count?: number; emoji?: string[] } = {}) {
  if (typeof document === "undefined" || reduceMotion()) return;
  let x = window.innerWidth / 2;
  let y = window.innerHeight / 3;
  if (origin instanceof HTMLElement) {
    const r = origin.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top + r.height / 2;
  } else if (origin) {
    ({ x, y } = origin);
  }

  const count = opts.count ?? 26;
  const emoji = opts.emoji ?? EMOJI;
  for (let i = 0; i < count; i++) {
    const el = document.createElement("span");
    const isEmoji = i % 7 === 0;
    el.textContent = isEmoji ? emoji[i % emoji.length] : "";
    el.setAttribute("aria-hidden", "true");
    Object.assign(el.style, {
      position: "fixed",
      left: `${x}px`,
      top: `${y}px`,
      zIndex: "100",
      pointerEvents: "none",
      width: isEmoji ? "auto" : `${6 + Math.random() * 6}px`,
      height: isEmoji ? "auto" : `${8 + Math.random() * 8}px`,
      fontSize: isEmoji ? "18px" : "0",
      borderRadius: Math.random() > 0.5 ? "50%" : "2px",
      background: isEmoji ? "transparent" : COLORS[i % COLORS.length],
    } satisfies Partial<CSSStyleDeclaration>);
    document.body.appendChild(el);

    const angle = (Math.random() * 1.4 - 0.7) * Math.PI - Math.PI / 2;
    const speed = 90 + Math.random() * 190;
    const dx = Math.cos(angle) * speed;
    const dy = Math.sin(angle) * speed;
    const spin = (Math.random() - 0.5) * 720;
    const fall = 140 + Math.random() * 120;
    el.animate(
      [
        { transform: "translate(-50%, -50%) rotate(0deg) scale(0.4)", opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${spin / 2}deg) scale(1)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx * 1.25}px), calc(-50% + ${dy + fall}px)) rotate(${spin}deg) scale(0.9)`, opacity: 0 },
      ],
      { duration: 1000 + Math.random() * 500, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)", fill: "forwards" }
    ).onfinish = () => el.remove();
  }
  window.dispatchEvent(new CustomEvent("mighty:celebrate"));
}

const FORMATTERS = {
  int: (n: number) => String(Math.round(n)),
  minutes: (n: number) => formatMinutes(Math.round(n)),
  percent: (n: number) => `${Math.round(n)}%`,
} as const;

/** Counts a number up from zero. Writes straight to the DOM so there is no per-frame React work. */
export function CountUp({ value, kind = "int", duration = 900, className }: { value: number; kind?: keyof typeof FORMATTERS; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const format = FORMATTERS[kind];

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduceMotion() || value === 0) {
      el.textContent = format(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      el.textContent = format(value * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    el.textContent = format(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, format]);

  return <span ref={ref} className={className}>{format(value)}</span>;
}
