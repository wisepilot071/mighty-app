"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

/**
 * The Mighty mascot. It floats gently, hops when you tap it, and hops again whenever
 * something is celebrated anywhere in the app (finishing a task, a focus session, a high-five).
 */
export function Mascot({ lines }: { lines: string[] }) {
  const [hop, setHop] = useState(0);
  const [i, setI] = useState(0);
  const [cheer, setCheer] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    const onCelebrate = () => {
      setHop((h) => h + 1);
      setCheer(["Boom! 🎉", "Nice one! ⭐", "That's the way! 💪", "Look at you go! 🔥"][Math.floor(Math.random() * 4)]);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCheer(null), 3500);
    };
    window.addEventListener("mighty:celebrate", onCelebrate);
    return () => {
      window.removeEventListener("mighty:celebrate", onCelebrate);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const text = cheer ?? lines[i % lines.length];

  return (
    <button
      onClick={() => {
        setHop((h) => h + 1);
        setCheer(null);
        setI((n) => n + 1);
      }}
      aria-label="Mighty says something new"
      className="group flex items-center gap-3 rounded-full text-left"
    >
      <span key={hop} className={hop > 0 ? "animate-hop" : "animate-bob"} style={{ display: "inline-block" }}>
        <Image src="/logo.jpg" alt="" width={56} height={56} priority className="size-14 rounded-full ring-2 ring-[#ffe14d] shadow-[0_6px_16px_rgb(255_200_0/0.35)]" />
      </span>
      <span key={text} className="animate-pop relative max-w-[16rem] rounded-2xl rounded-bl-sm bg-surface px-3.5 py-2 text-small shadow-1 ring-1 ring-border sm:max-w-sm" aria-live="polite">
        {text}
      </span>
    </button>
  );
}
