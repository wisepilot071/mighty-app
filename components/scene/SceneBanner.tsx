"use client";

import { useRef, type ReactNode } from "react";
import clsx from "clsx";

/**
 * Wraps a LibraryScene in a banner that reacts to the pointer: the scene layers drift at different
 * speeds (2.5D depth), a warm pool of lamp light follows the cursor, and a press sends a ripple of
 * light across the room. It writes CSS variables and a throwaway node directly on the element, so it
 * never re-renders. Touch and reduced-motion users get the static scene.
 */
export function SceneBanner({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLElement>(null);
  const frame = useRef(0);

  function onMove(e: React.PointerEvent<HTMLElement>) {
    if (e.pointerType !== "mouse") return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty("--px", String((x - 0.5) * 2));
      el.style.setProperty("--py", String((y - 0.5) * 2));
      el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
    });
  }

  function onLeave() {
    const el = ref.current;
    if (!el) return;
    cancelAnimationFrame(frame.current);
    el.style.setProperty("--px", "0");
    el.style.setProperty("--py", "0");
  }

  function onDown(e: React.PointerEvent<HTMLElement>) {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if ((e.target as Element).closest("a,button,input,select,textarea")) return;
    const r = el.getBoundingClientRect();
    const ring = document.createElement("span");
    ring.className = "scene-ripple";
    ring.style.left = `${e.clientX - r.left}px`;
    ring.style.top = `${e.clientY - r.top}px`;
    ring.addEventListener("animationend", () => ring.remove());
    el.appendChild(ring);
  }

  return (
    <header ref={ref} onPointerMove={onMove} onPointerLeave={onLeave} onPointerDown={onDown} className={clsx("scene-banner", className)}>
      {children}
    </header>
  );
}
