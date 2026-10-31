"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import clsx from "clsx";

export const AMBIENCE_KEY = "mighty_ambience";
const EVENT = "mighty:ambience";

type Daypart = "dawn" | "day" | "dusk" | "night";

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
}
interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
}

function readEnabled(): boolean {
  try {
    return window.localStorage.getItem(AMBIENCE_KEY) !== "off";
  } catch {
    return true;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useAmbience(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, readEnabled, () => true);
  const set = (next: boolean) => {
    try {
      window.localStorage.setItem(AMBIENCE_KEY, next ? "on" : "off");
    } catch {
      /* preference just won't persist */
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return [on, set];
}

const MOTE_COLOR: Record<Daypart, string> = {
  dawn: "255, 214, 160",
  day: "255, 226, 150",
  dusk: "255, 190, 120",
  night: "255, 233, 140",
};

/**
 * The room's atmosphere, drawn behind the whole app: golden dust by day, fireflies at night, and
 * streaks of rain with the odd flash of lightning when a deadline is close. Motes drift away from the
 * cursor. It also gives pastel tiles a light sheen that follows the pointer.
 *
 * Switched off for reduced motion, for low-end devices, when the tab is hidden, and from Settings.
 */
export function Ambience({ daypart, rain }: { daypart: Daypart; rain: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [on] = useAmbience();

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !on) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lowEnd = (navigator.hardwareConcurrency ?? 8) <= 2;
    if (reduced.matches || lowEnd) return;

    const root = document.documentElement;
    const color = MOTE_COLOR[daypart];
    const firefly = daypart === "night";
    let w = 0;
    let h = 0;
    let raf = 0;
    let last = 0;
    let flash = 0;
    let motes: Mote[] = [];
    let drops: Drop[] = [];
    const mouse = { x: -999, y: -999 };
    const timers: number[] = [];

    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const phone = w < 768;
      const moteCount = Math.min(64, Math.round((w * h) / 26000)) * (phone ? 0.5 : 1) * (rain ? 0.5 : 1);
      motes = Array.from({ length: Math.round(moteCount) }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.12,
        vy: -0.05 - Math.random() * 0.14,
        r: firefly ? 1.6 + Math.random() * 1.6 : 0.8 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
      }));
      const dropCount = rain ? (phone ? 45 : 90) : 0;
      drops = Array.from({ length: dropCount }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        len: 10 + Math.random() * 14,
        speed: 11 + Math.random() * 7,
      }));
    }

    function frame(t: number) {
      const dt = Math.min(2.5, (t - last) / 16.67 || 1);
      last = t;
      ctx!.clearRect(0, 0, w, h);

      for (const m of motes) {
        const dx = m.x - mouse.x;
        const dy = m.y - mouse.y;
        const d = Math.hypot(dx, dy);
        if (d < 130 && d > 0.01) {
          const push = (1 - d / 130) * 0.55;
          m.vx += (dx / d) * push;
          m.vy += (dy / d) * push;
        }
        m.vx *= 0.965;
        m.vy = m.vy * 0.965 + (-0.06 - Math.random() * 0.002) * 0.035;
        m.x += (m.vx + Math.sin(t / 1800 + m.phase) * 0.08) * dt;
        m.y += m.vy * dt;
        if (m.y < -10) { m.y = h + 10; m.x = Math.random() * w; }
        if (m.x < -10) m.x = w + 10;
        if (m.x > w + 10) m.x = -10;

        const pulse = 0.5 + 0.5 * Math.sin(t / (firefly ? 700 : 1500) + m.phase);
        const a = firefly ? 0.15 + pulse * 0.75 : 0.25 + pulse * 0.4;
        if (firefly) {
          const g = ctx!.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 6);
          g.addColorStop(0, `rgba(${color}, ${a})`);
          g.addColorStop(1, `rgba(${color}, 0)`);
          ctx!.fillStyle = g;
          ctx!.beginPath();
          ctx!.arc(m.x, m.y, m.r * 6, 0, Math.PI * 2);
          ctx!.fill();
        } else {
          ctx!.fillStyle = `rgba(${color}, ${a})`;
          ctx!.beginPath();
          ctx!.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx!.fill();
        }
      }

      if (drops.length) {
        ctx!.strokeStyle = "rgba(170, 200, 235, 0.38)";
        ctx!.lineWidth = 1.1;
        ctx!.beginPath();
        for (const d of drops) {
          ctx!.moveTo(d.x, d.y);
          ctx!.lineTo(d.x - d.len * 0.12, d.y + d.len);
          d.y += d.speed * dt;
          d.x -= d.speed * 0.12 * dt;
          if (d.y > h) { d.y = -d.len; d.x = Math.random() * (w + 80); }
        }
        ctx!.stroke();
      }

      if (flash > 0.01) {
        ctx!.fillStyle = `rgba(235, 242, 255, ${flash * 0.2})`;
        ctx!.fillRect(0, 0, w, h);
        flash *= 0.9;
      }

      raf = requestAnimationFrame(frame);
    }

    function strike() {
      flash = 1;
      root.dataset.flash = "1";
      timers.push(window.setTimeout(() => { delete root.dataset.flash; }, 1000));
      timers.push(window.setTimeout(strike, 22000 + Math.random() * 26000));
    }

    function start() {
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }
    function stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    const onVisibility = () => (document.hidden ? stop() : start());
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    const onLeave = () => { mouse.x = mouse.y = -999; };

    size();
    start();
    if (rain) timers.push(window.setTimeout(strike, 1600));
    window.addEventListener("resize", size);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      timers.forEach(window.clearTimeout);
      delete root.dataset.flash;
      window.removeEventListener("resize", size);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [daypart, rain, on]);

  // light sheen on pastel tiles that follows the pointer (CSS reads --tmx / --tmy)
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const onMove = (e: PointerEvent) => {
      const tile = (e.target as Element | null)?.closest?.(".tile") as HTMLElement | null;
      if (!tile) return;
      const r = tile.getBoundingClientRect();
      tile.style.setProperty("--tmx", `${(((e.clientX - r.left) / r.width) * 100).toFixed(0)}%`);
      tile.style.setProperty("--tmy", `${(((e.clientY - r.top) / r.height) * 100).toFixed(0)}%`);
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => document.removeEventListener("pointermove", onMove);
  }, []);

  return <canvas ref={canvasRef} aria-hidden className={clsx("pointer-events-none fixed inset-0 -z-10 size-full", !on && "hidden")} />;
}

/** The "Ambience" switch for Settings: the pause control for every effect above. */
export function AmbienceSwitch() {
  const [on, set] = useAmbience();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Room ambience"
      onClick={() => set(!on)}
      className={clsx(
        "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200",
        on ? "bg-accent" : "bg-sunken ring-1 ring-border-strong"
      )}
    >
      <span className={clsx("absolute top-0.5 size-6 rounded-full bg-white shadow-1 transition-all duration-200", on ? "left-[1.375rem]" : "left-0.5")} />
    </button>
  );
}
