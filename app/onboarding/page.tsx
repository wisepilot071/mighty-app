"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Check, ChevronLeft, Minus, Plus, Rocket } from "lucide-react";
import clsx from "clsx";
import { Stage } from "@/components/onboarding/Stage";
import { Journey } from "@/components/onboarding/Journey";
import { DAY_MAX, DAY_MIN, DayTrack } from "@/components/onboarding/DayTrack";
import { Avatar } from "@/components/Avatar";
import { SubjectIcon } from "@/components/SubjectIcon";
import { celebrate, CountUp } from "@/components/dash/fx";
import { useToast } from "@/components/Toast";
import { formatHHMMForDisplay, formatMinutes, toHHMM } from "@/lib/time";

const STEPS = ["Who", "Subjects", "Window", "Break", "Launch"];

const SUBJECTS = [
  { name: "AI & Its Applications", color: "#8b8cf7", icon: "brain" },
  { name: "Business Framework", color: "#f5a524", icon: "briefcase" },
  { name: "SID / Class Morphing", color: "#2dd4bf", icon: "shuffle" },
  { name: "Finance", color: "#34d399", icon: "banknote" },
  { name: "Data", color: "#60a5fa", icon: "database" },
  { name: "Power of Communication", color: "#f472b6", icon: "mic" },
  { name: "The Art of Selling", color: "#fb923c", icon: "handshake" },
  { name: "Entrepreneurship", color: "#a78bfa", icon: "rocket" },
];

const PEOPLE = [
  { slug: "sagar", name: "Sagar", blurb: "Planner. Night owl. 🦉" },
  { slug: "mighty", name: "Mighty", blurb: "Hero of the group. 💪" },
];

const TAGLINE = "Know what to study. Know when to study it. Never lose what you learned.";
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const snap = (v: number) => Math.round(v / 15) * 15;

/** A card that leans toward your cursor like a physical object. */
function TiltCard({ children, selected, dimmed, onClick, label }: { children: React.ReactNode; selected: boolean; dimmed: boolean; onClick: () => void; label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <button
      ref={ref}
      role="radio"
      aria-checked={selected}
      aria-label={label}
      onClick={onClick}
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el || reduceMotion()) return;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = `perspective(700px) rotateY(${x * 18}deg) rotateX(${-y * 18}deg) scale(1.04)`;
      }}
      onPointerLeave={() => { if (ref.current) ref.current.style.transform = ""; }}
      className={clsx(
        "relative flex flex-col items-center gap-3 rounded-[28px] border p-6 text-center transition-[transform,opacity,border-color,background-color] duration-300 will-change-transform",
        selected ? "animate-glow border-[#4fd8a8] bg-[#4fd8a8]/15" : "border-white/15 bg-white/[0.06] hover:border-white/40",
        dimmed && "scale-95 opacity-40"
      )}
    >
      {children}
    </button>
  );
}

export default function OnboardingPage() {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(-1); // -1 = splash
  const [dir, setDir] = useState<"forward" | "back">("forward");
  const [slug, setSlug] = useState<string | null>(null);
  const [start, setStart] = useState(18 * 60);
  const [end, setEnd] = useState(23 * 60);
  const [breakOn, setBreakOn] = useState(true);
  const [breakStart, setBreakStart] = useState(20 * 60 + 30);
  const [breakLen, setBreakLen] = useState(30);
  const [hours, setHours] = useState(15);
  const [typed, setTyped] = useState(0);
  const [launch, setLaunch] = useState<{ x: number; y: number } | null>(null);

  const person = PEOPLE.find((p) => p.slug === slug);
  const windowMin = end - start;
  const windowError = windowMin < 60 ? "Give yourself at least an hour. Short sessions are fine, zero isn't." : null;
  const bs = Math.max(start, Math.min(breakStart, end - breakLen));

  // typewriter for the tagline on the splash screen
  useEffect(() => {
    if (step !== -1) return;
    if (reduceMotion()) {
      const id = window.setTimeout(() => setTyped(TAGLINE.length), 0);
      return () => window.clearTimeout(id);
    }
    const id = window.setInterval(() => setTyped((n) => (n >= TAGLINE.length ? n : n + 1)), 38);
    return () => window.clearInterval(id);
  }, [step]);

  const go = (next: number) => {
    setDir(next > step ? "forward" : "back");
    setStep(next);
  };

  const guide = [
    person ? `Hey ${person.name}! Great to meet you 🎉` : "Hi! I'm Mighty. Who's studying today?",
    "Your 8 subjects are loaded. Rename them anytime.",
    "When do you study best? Drag the sun and the moon.",
    "Protect a break. Every hero needs snacks ☕",
    "That's everything. Ready for lift-off?",
  ][step] ?? "";

  async function finish(e: React.MouseEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    setLaunch({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    celebrate(e.currentTarget, { count: 70, emoji: ["🚀", "⭐", "✨", "🎉"] });
    const pause = new Promise((res) => window.setTimeout(res, reduceMotion() ? 200 : 1900));
    try {
      const [res] = await Promise.all([
        fetch("/api/onboarding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug,
            earliestStudyStart: toHHMM(start),
            dailyEndTime: toHHMM(end),
            protectedBreaks: breakOn ? [{ label: "Break", start: toHHMM(bs), end: toHHMM(bs + breakLen) }] : [],
            weeklyTargetMinutes: hours * 60,
          }),
        }),
        pause,
      ]);
      if (!res.ok) throw new Error();
      router.push("/");
      router.refresh();
    } catch {
      setLaunch(null);
      toast.error("Couldn't finish setup", "Nothing was saved. Try again.");
    }
  }

  return (
    <Stage>
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 pb-10">
        {/* ─────────── splash ─────────── */}
        {step === -1 && (
          <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
            <div className="relative mb-6 flex size-48 items-center justify-center [@media(min-height:760px)]:mb-10 [@media(min-height:760px)]:size-56">
              {[0, 1, 2].map((i) => <span key={i} aria-hidden className="animate-ring-pulse absolute size-40 rounded-full border border-[#ffe14d]/60" style={{ ["--d" as string]: `${i * 0.85}s` }} />)}
              {["📚", "✏️", "🧠", "⭐", "⏰", "💡"].map((e, i) => (
                <span key={e} aria-hidden className="animate-orbit absolute text-2xl" style={{ ["--r" as string]: i % 2 ? "112px" : "92px", ["--t" as string]: `${8 + i * 1.7}s`, animationDelay: `${-i * 1.4}s` }}>{e}</span>
              ))}
              <span className="animate-rise relative" style={{ ["--d" as string]: "150ms" }}>
                <span className="animate-bob block">
                  <Image src="/logo.jpg" alt="Mighty App mascot" width={132} height={132} priority className="size-32 rounded-full ring-4 ring-[#ffe14d] shadow-[0_0_60px_rgb(255_225_77/0.5)]" />
                </span>
              </span>
            </div>

            <h1 className="text-[clamp(2.4rem,9vw,4.6rem)] font-semibold uppercase leading-none tracking-[0.06em]" style={{ fontFamily: "var(--font-display)" }} aria-label="Mighty App">
              {"MIGHTY APP".split("").map((c, i) => (
                <span key={i} aria-hidden className="animate-letter" style={{ ["--d" as string]: `${500 + i * 70}ms`, whiteSpace: "pre" }}>{c}</span>
              ))}
            </h1>
            <p className="mt-4 min-h-12 max-w-md text-body text-white/75" aria-label={TAGLINE}>
              <span aria-hidden>{TAGLINE.slice(0, typed)}<span className="animate-caret ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 bg-[#4fd8a8]" /></span>
            </p>
            <button
              onClick={() => go(0)}
              className="animate-rise group relative mt-5 inline-flex min-h-14 items-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-[#4fd8a8] to-[#ffd24d] px-9 text-body font-semibold text-[#06231a] shadow-[0_10px_40px_rgb(79_216_168/0.45)] transition-transform duration-200 hover:scale-105 active:scale-95"
              style={{ ["--d" as string]: "1900ms" }}
            >
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/40 [animation:shimmer-sweep_2.8s_ease-in-out_infinite]" />
              Let&apos;s begin <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden />
            </button>
          </div>
        )}

        {/* ─────────── journey ─────────── */}
        {step >= 0 && (
          <>
            <Journey steps={STEPS} current={step} />
            <div key={guide} className="animate-pop mx-auto mt-5 max-w-md rounded-2xl rounded-tl-sm bg-white px-4 py-2.5 text-center text-small font-medium text-[#0b0f1a] shadow-lg" aria-live="polite">{guide}</div>

            <div key={step} className={clsx("mt-6 flex flex-1 flex-col", dir === "forward" ? "animate-step-forward" : "animate-step-back")}>
              <div className="rounded-[32px] border border-white/10 bg-white/[0.06] p-5 backdrop-blur-xl sm:p-8">
                {/* who */}
                {step === 0 && (
                  <div>
                    <h2 className="text-h1 text-center">Who&apos;s studying?</h2>
                    <p className="mt-1 text-center text-small text-white/60">Each of you gets your own schedule, tasks and progress.</p>
                    <div role="radiogroup" aria-label="Choose your profile" className="mt-6 grid grid-cols-2 gap-4">
                      {PEOPLE.map((p) => (
                        <TiltCard
                          key={p.slug}
                          label={`${p.name}. ${p.blurb}`}
                          selected={slug === p.slug}
                          dimmed={!!slug && slug !== p.slug}
                          onClick={() => { setSlug(p.slug); celebrate({ x: window.innerWidth / 2, y: window.innerHeight / 2 }, { count: 22 }); }}
                        >
                          <Avatar slug={p.slug} name={p.name} size={104} className={clsx("ring-4 transition-all duration-300", slug === p.slug ? "ring-[#4fd8a8]" : "ring-white/20")} />
                          <span className="text-h2">{p.name}</span>
                          <span className="text-small text-white/60">{p.blurb}</span>
                          {slug === p.slug && (
                            <span className="animate-hop absolute right-3 top-3 flex size-7 items-center justify-center rounded-full bg-[#4fd8a8] text-[#04231a]"><Check size={16} strokeWidth={3} aria-hidden /></span>
                          )}
                        </TiltCard>
                      ))}
                    </div>
                  </div>
                )}

                {/* subjects */}
                {step === 1 && (
                  <div>
                    <h2 className="text-h1 text-center">Your 8 subjects</h2>
                    <p className="mt-1 text-center text-small text-white/60">Pre-loaded from your workload. You can rename or change any of them later.</p>
                    <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {SUBJECTS.map((s, i) => (
                        <li
                          key={s.name}
                          className="animate-fly"
                          style={{ ["--d" as string]: `${i * 90}ms`, ["--fx" as string]: `${((i % 4) - 1.5) * 90}px`, ["--fy" as string]: `${70 + (i % 3) * 36}px`, ["--fr" as string]: `${(i % 2 ? 1 : -1) * (10 + i * 2)}deg` }}
                        >
                          <span
                            className="flex h-full min-h-28 flex-col items-center justify-center gap-2 rounded-[22px] border p-3 text-center text-small font-medium transition-transform duration-200 hover:-rotate-2 hover:scale-105"
                            style={{ borderColor: `${s.color}66`, backgroundColor: `${s.color}22` }}
                          >
                            <span className="flex size-10 items-center justify-center rounded-full" style={{ backgroundColor: s.color, color: "#0b0f1a" }}><SubjectIcon icon={s.icon} size={18} aria-hidden /></span>
                            {s.name}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="animate-rise mt-5 flex items-center justify-center gap-2 text-small font-medium text-[#4fd8a8]" style={{ ["--d" as string]: "1000ms" }}><Check size={16} aria-hidden /> 8 of 8 subjects ready</p>
                  </div>
                )}

                {/* window */}
                {step === 2 && (
                  <div>
                    <h2 className="text-h1 text-center">Your study window</h2>
                    <p className="mt-1 text-center text-small text-white/60">Nothing is ever scheduled outside it. We won&apos;t pretend you have more time than you do.</p>
                    <div className="mt-6"><DayTrack start={start} end={end} /></div>
                    <div className="mt-4 grid gap-1 sm:grid-cols-2 sm:gap-6">
                      <label className="block">
                        <span className="flex items-baseline justify-between text-small"><span>🌅 Day starts</span><span className="text-meta text-white">{formatHHMMForDisplay(toHHMM(start))}</span></span>
                        <input type="range" className="day-range" min={DAY_MIN} max={20 * 60} step={15} value={start} onChange={(e) => setStart(snap(Number(e.target.value)))} aria-label="Day starts" />
                      </label>
                      <label className="block">
                        <span className="flex items-baseline justify-between text-small"><span>🌙 Day ends</span><span className="text-meta text-white">{formatHHMMForDisplay(toHHMM(end))}</span></span>
                        <input type="range" className="day-range" style={{ ["--thumb" as string]: "#f0568f" }} min={18 * 60} max={DAY_MAX - 15} step={15} value={end} onChange={(e) => setEnd(snap(Number(e.target.value)))} aria-label="Day ends" />
                      </label>
                    </div>
                    <p className="text-center text-small text-white/70">
                      That&apos;s <span className="text-h3 text-white"><CountUp value={Math.max(0, windowMin)} kind="minutes" /></span> a day of real study time.
                    </p>
                    {windowError && <p role="alert" className="mt-2 text-center text-caption text-[#ff9aa2]">{windowError}</p>}

                    <div className="mt-6 flex items-center justify-center gap-5 border-t border-white/10 pt-5">
                      <button onClick={() => setHours((h) => Math.max(3, h - 1))} aria-label="Fewer weekly hours" className="flex size-11 items-center justify-center rounded-full bg-white/10 transition-transform hover:scale-110 active:scale-90"><Minus size={18} aria-hidden /></button>
                      <div className="text-center">
                        <p key={hours} className="animate-pop text-display tabular" style={{ fontFamily: "var(--font-display)" }}>{hours}<span className="text-h2 text-white/60">h</span></p>
                        <p className="text-caption text-white/60">weekly goal. Realistic beats ambitious.</p>
                      </div>
                      <button onClick={() => setHours((h) => Math.min(40, h + 1))} aria-label="More weekly hours" className="flex size-11 items-center justify-center rounded-full bg-white/10 transition-transform hover:scale-110 active:scale-90"><Plus size={18} aria-hidden /></button>
                    </div>
                  </div>
                )}

                {/* break */}
                {step === 3 && (
                  <div>
                    <h2 className="text-h1 text-center">Protect a break</h2>
                    <p className="mt-1 text-center text-small text-white/60">This time stays yours. Study is never placed in it.</p>
                    <div className="mt-6"><DayTrack start={start} end={end} breakStart={breakOn ? bs : undefined} breakEnd={breakOn ? bs + breakLen : undefined} /></div>
                    <div className="mt-4 flex justify-center">
                      <button role="switch" aria-checked={breakOn} onClick={() => setBreakOn((v) => !v)} className="inline-flex min-h-10 items-center gap-2.5 rounded-full bg-white/10 px-4 text-small font-medium transition-colors hover:bg-white/15">
                        <span className={clsx("relative h-6 w-11 rounded-full transition-colors duration-300", breakOn ? "bg-[#f0568f]" : "bg-white/25")}>
                          <span className={clsx("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all duration-300", breakOn ? "left-[1.4rem]" : "left-0.5")} />
                        </span>
                        {breakOn ? "I want a protected break" : "No break for me"}
                      </button>
                    </div>
                    {breakOn && (
                      <div className="animate-enter mt-3 grid gap-1 sm:grid-cols-2 sm:gap-6">
                        <label className="block">
                          <span className="flex items-baseline justify-between text-small"><span>☕ Starts</span><span className="text-meta text-white">{formatHHMMForDisplay(toHHMM(bs))}</span></span>
                          <input type="range" className="day-range" style={{ ["--thumb" as string]: "#f0568f" }} min={start} max={Math.max(start, end - breakLen)} step={15} value={bs} onChange={(e) => setBreakStart(snap(Number(e.target.value)))} aria-label="Break starts" />
                        </label>
                        <label className="block">
                          <span className="flex items-baseline justify-between text-small"><span>⏳ Length</span><span className="text-meta text-white">{formatMinutes(breakLen)}</span></span>
                          <input type="range" className="day-range" style={{ ["--thumb" as string]: "#ffd24d" }} min={15} max={90} step={15} value={breakLen} onChange={(e) => setBreakLen(Number(e.target.value))} aria-label="Break length" />
                        </label>
                      </div>
                    )}
                  </div>
                )}

                {/* launch */}
                {step === 4 && (
                  <div className="text-center">
                    <h2 className="text-h1">You&apos;re all set{person ? `, ${person.name}` : ""} 🚀</h2>
                    <p className="mt-1 text-small text-white/60">Your first plan gets built from the time you actually have.</p>
                    <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                      {[
                        { cls: "tile-mint", t: "Study window", v: `${formatHHMMForDisplay(toHHMM(start))} – ${formatHHMMForDisplay(toHHMM(end))}`, e: "🌅" },
                        { cls: "tile-pink", t: "Protected break", v: breakOn ? `${formatHHMMForDisplay(toHHMM(bs))} · ${formatMinutes(breakLen)}` : "None", e: "☕" },
                        { cls: "tile-yellow", t: "Weekly goal", v: `${hours} hours`, e: "🎯" },
                        { cls: "tile-lilac", t: "Subjects", v: "8 ready", e: "📚" },
                      ].map((c, i) => (
                        <li key={c.t} className={clsx("tile animate-fly flex items-center gap-3 p-4 text-left", c.cls)} style={{ ["--d" as string]: `${i * 110}ms`, ["--fx" as string]: `${i % 2 ? 60 : -60}px`, ["--fy" as string]: "50px", ["--fr" as string]: `${i % 2 ? 8 : -8}deg` }}>
                          <span className="text-2xl" aria-hidden>{c.e}</span>
                          <span><span className="block text-caption text-[var(--tile-fg-2)]">{c.t}</span><span className="text-h3">{c.v}</span></span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* controls */}
              <div className="mt-5 flex items-center justify-between gap-3">
                <button onClick={() => go(step - 1)} disabled={step === 0} className="inline-flex min-h-12 items-center gap-1 rounded-full px-4 text-small font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-0">
                  <ChevronLeft size={16} aria-hidden /> Back
                </button>
                {step < 4 ? (
                  <button
                    onClick={() => { if (step === 2) setBreakStart((b) => Math.max(start, Math.min(b, end - breakLen))); go(step + 1); }}
                    disabled={(step === 0 && !slug) || (step === 2 && !!windowError)}
                    className={clsx(
                      "inline-flex min-h-12 items-center gap-2 rounded-full bg-gradient-to-r from-[#4fd8a8] to-[#9be8c8] px-7 text-body font-semibold text-[#06231a] transition-all duration-200 hover:scale-105 active:scale-95 disabled:pointer-events-none disabled:opacity-35",
                      (step !== 0 || slug) && "animate-glow"
                    )}
                  >
                    Continue <ArrowRight size={17} aria-hidden />
                  </button>
                ) : (
                  <button
                    onClick={finish}
                    disabled={!!launch}
                    className="animate-glow group relative inline-flex min-h-14 items-center gap-2.5 overflow-hidden rounded-full bg-gradient-to-r from-[#ff8a5b] to-[#f0568f] px-8 text-body font-semibold text-white shadow-[0_10px_40px_rgb(240_86_143/0.5)] transition-transform duration-200 hover:scale-105 active:scale-95"
                  >
                    <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/30 [animation:shimmer-sweep_2.4s_ease-in-out_infinite]" />
                    <Rocket size={18} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:rotate-12" aria-hidden /> Launch Mighty App
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* liftoff: a circle of colour grows from the button and takes over the screen */}
      {launch && (
        <div
          role="status"
          aria-live="polite"
          className="animate-launch fixed inset-0 z-[200] flex flex-col items-center justify-center gap-5 text-center text-white"
          style={{ background: "linear-gradient(135deg, var(--hero-from), var(--hero-to))", ["--lx" as string]: `${launch.x}px`, ["--ly" as string]: `${launch.y}px` }}
        >
          <span className="animate-hop inline-block [animation-iteration-count:infinite]">
            <Image src="/logo.jpg" alt="" width={120} height={120} className="size-28 rounded-full ring-4 ring-white shadow-2xl" />
          </span>
          <p className="text-h1">Building your first plan…</p>
          <span className="h-1.5 w-48 overflow-hidden rounded-full bg-white/30"><span className="block h-full w-full origin-left animate-[grow-up_1.8s_ease-in-out_infinite] rounded-full bg-white [animation-name:none] [transform:scaleX(0.6)]" /></span>
        </div>
      )}
    </Stage>
  );
}
