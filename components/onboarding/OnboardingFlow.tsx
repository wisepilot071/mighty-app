"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Check, ChevronLeft, Minus, Plus, RefreshCw, Rocket } from "lucide-react";
import clsx from "clsx";
import { Stage } from "@/components/onboarding/Stage";
import { Journey } from "@/components/onboarding/Journey";
import { DAY_MAX, DAY_MIN, DayTrack } from "@/components/onboarding/DayTrack";
import { SubjectIcon } from "@/components/SubjectIcon";
import { celebrate, CountUp } from "@/components/dash/fx";
import { useToast } from "@/components/Toast";
import { formatHHMMForDisplay, formatMinutes, toHHMM } from "@/lib/time";

const STEPS = ["Courses", "Priorities", "Window", "Break", "Launch"];

type Choice = "P0" | "P1" | "P2";
interface SubjectRow {
  id: string;
  name: string;
  color: string;
  icon: string;
  priority: string;
}

const CHOICES: { value: Choice; label: string; hint: string }[] = [
  { value: "P0", label: "Focus", hint: "Scheduled first, every day" },
  { value: "P1", label: "Extra work", hint: "Boosted, every other day" },
  { value: "P2", label: "Normal", hint: "Planned as usual" },
];
const MAX_FOCUS = 3;

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const snap = (v: number) => Math.round(v / 15) * 15;

export function OnboardingFlow({ name }: { name: string }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"forward" | "back">("forward");
  const [subjects, setSubjects] = useState<SubjectRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [prio, setPrio] = useState<Record<string, Choice>>({});
  const [start, setStart] = useState(18 * 60);
  const [end, setEnd] = useState(23 * 60);
  const [breakOn, setBreakOn] = useState(true);
  const [breakStart, setBreakStart] = useState(20 * 60 + 30);
  const [breakLen, setBreakLen] = useState(30);
  const [hours, setHours] = useState(15);
  const [launch, setLaunch] = useState<{ x: number; y: number } | null>(null);
  const started = useRef(false);

  const windowMin = end - start;
  const windowError = windowMin < 60 ? "Give yourself at least an hour. Short sessions are fine, zero isn't." : null;
  const bs = Math.max(start, Math.min(breakStart, end - breakLen));
  const focusCount = Object.values(prio).filter((p) => p === "P0").length;
  const focusNames = (subjects ?? []).filter((s) => prio[s.id] === "P0").map((s) => s.name);

  // Read this student's own courses from Nexus (their token, their term) and turn them into subjects.
  const readNexus = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch("/api/mesa/sync", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't read Nexus.");
      const rows = data.subjects as SubjectRow[];
      setSubjects(rows);
      setPrio(Object.fromEntries(rows.map((s) => [s.id, s.priority === "P0" || s.priority === "P1" ? (s.priority as Choice) : "P2"])));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Couldn't read Nexus.");
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void readNexus();
  }, [readNexus]);

  const go = (next: number) => {
    setDir(next > step ? "forward" : "back");
    setStep(next);
  };

  const guide =
    [
      subjects ? `Hi ${name.split(" ")[0]}! I found ${subjects.length} course${subjects.length === 1 ? "" : "s"} for this term 📚` : `Hi ${name.split(" ")[0]}! Reading your Nexus…`,
      "Which ones matter most right now? You decide.",
      "When do you study best? Drag the sun and the moon.",
      "Protect a break. Every hero needs snacks ☕",
      "That's everything. Ready for lift-off?",
    ][step] ?? "";

  function choose(id: string, value: Choice) {
    if (value === "P0" && prio[id] !== "P0" && focusCount >= MAX_FOCUS) {
      toast.error(`Up to ${MAX_FOCUS} focus subjects`, "Focus subjects get scheduled first every day, so pick the few that matter most.");
      return;
    }
    setPrio((p) => ({ ...p, [id]: value }));
  }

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
            earliestStudyStart: toHHMM(start),
            dailyEndTime: toHHMM(end),
            protectedBreaks: breakOn ? [{ label: "Break", start: toHHMM(bs), end: toHHMM(bs + breakLen) }] : [],
            weeklyTargetMinutes: hours * 60,
            priorities: prio,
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

  const canContinue = (step !== 0 || !!subjects) && !(step === 2 && windowError);

  return (
    <Stage>
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 pb-10 pt-6">
        <Journey steps={STEPS} current={step} />
        <div key={guide} className="animate-pop mx-auto mt-5 max-w-md rounded-2xl rounded-tl-sm bg-white px-4 py-2.5 text-center text-small font-medium text-[#0b0f1a] shadow-lg" aria-live="polite">{guide}</div>

        <div key={step} className={clsx("mt-6 flex flex-1 flex-col", dir === "forward" ? "animate-step-forward" : "animate-step-back")}>
          <div className="rounded-[32px] border border-white/10 bg-white/[0.06] p-5 backdrop-blur-xl sm:p-8">
            {/* courses */}
            {step === 0 && (
              <div>
                <h2 className="text-h1 text-center">Your courses this term</h2>
                {!subjects && !loadError && (
                  <div className="flex flex-col items-center py-10 text-center" role="status" aria-live="polite">
                    <span className="animate-bob text-5xl" aria-hidden>📚</span>
                    <p className="mt-4 text-small text-white/70">Reading your courses, timetable and deadlines from Nexus…</p>
                  </div>
                )}
                {loadError && (
                  <div className="py-8 text-center">
                    <p role="alert" className="text-small text-[#ff9aa2]">{loadError}</p>
                    <button onClick={() => { setLoadError(null); void readNexus(); }} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white/10 px-5 text-small font-medium transition-colors hover:bg-white/15">
                      <RefreshCw size={15} aria-hidden /> Try again
                    </button>
                  </div>
                )}
                {subjects && (
                  <>
                    <p className="mt-1 text-center text-small text-white/60">Pulled straight from your Nexus. They refresh whenever you sync.</p>
                    {subjects.length === 0 ? (
                      <p className="mt-6 text-center text-small text-white/70">No courses found for the current term yet. You can still continue and add subjects yourself later.</p>
                    ) : (
                      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {subjects.map((s, i) => (
                          <li key={s.id} className="animate-fly" style={{ ["--d" as string]: `${i * 70}ms`, ["--fx" as string]: `${((i % 3) - 1) * 80}px`, ["--fy" as string]: `${60 + (i % 3) * 30}px`, ["--fr" as string]: `${(i % 2 ? 1 : -1) * (8 + i)}deg` }}>
                            <span className="flex h-full min-h-28 flex-col items-center justify-center gap-2 rounded-[22px] border p-3 text-center text-small font-medium transition-transform duration-200 hover:-rotate-2 hover:scale-105" style={{ borderColor: `${s.color}66`, backgroundColor: `${s.color}22` }}>
                              <span className="flex size-10 items-center justify-center rounded-full" style={{ backgroundColor: s.color, color: "#0b0f1a" }}><SubjectIcon icon={s.icon} size={18} aria-hidden /></span>
                              {s.name}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="animate-rise mt-5 flex items-center justify-center gap-2 text-small font-medium text-[#4fd8a8]" style={{ ["--d" as string]: "900ms" }}><Check size={16} aria-hidden /> {subjects.length} subject{subjects.length === 1 ? "" : "s"} ready</p>
                  </>
                )}
              </div>
            )}

            {/* priorities */}
            {step === 1 && (
              <div>
                <h2 className="text-h1 text-center">What matters most right now?</h2>
                <p className="mt-1 text-center text-small text-white/60">Pick up to {MAX_FOCUS} focus subjects and mark any that need extra work. The planner puts them first, every day.</p>
                {(subjects ?? []).length === 0 ? (
                  <p className="mt-6 text-center text-small text-white/70">Nothing to choose yet. You can set priorities later in Settings.</p>
                ) : (
                  <ul className="mt-6 space-y-2.5">
                    {(subjects ?? []).map((s) => (
                      <li key={s.id} className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-3 sm:flex-row sm:items-center sm:justify-between">
                        <span className="flex min-w-0 items-center gap-2.5 text-small font-medium">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: s.color, color: "#0b0f1a" }}><SubjectIcon icon={s.icon} size={15} aria-hidden /></span>
                          <span className="truncate">{s.name}</span>
                        </span>
                        <span role="radiogroup" aria-label={`Priority for ${s.name}`} className="flex shrink-0 gap-1 rounded-full bg-black/25 p-1">
                          {CHOICES.map((c) => (
                            <button
                              key={c.value}
                              role="radio"
                              aria-checked={prio[s.id] === c.value}
                              title={c.hint}
                              onClick={() => choose(s.id, c.value)}
                              className={clsx(
                                "min-h-9 rounded-full px-3.5 text-caption font-medium transition-all duration-150",
                                prio[s.id] === c.value ? (c.value === "P0" ? "bg-[#ffd24d] text-[#2b2100]" : c.value === "P1" ? "bg-[#f0568f] text-white" : "bg-white text-[#0b0f1a]") : "text-white/70 hover:bg-white/10"
                              )}
                            >
                              {c.label}
                            </button>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-4 text-center text-caption text-white/55">{focusCount} of {MAX_FOCUS} focus subjects chosen. You can change this any time in Settings.</p>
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
                <h2 className="text-h1">You&apos;re all set, {name.split(" ")[0]} 🚀</h2>
                <p className="mt-1 text-small text-white/60">Your first plan gets built from the time you actually have.</p>
                <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                  {[
                    { cls: "tile-mint", t: "Study window", v: `${formatHHMMForDisplay(toHHMM(start))} – ${formatHHMMForDisplay(toHHMM(end))}`, e: "🌅" },
                    { cls: "tile-pink", t: "Protected break", v: breakOn ? `${formatHHMMForDisplay(toHHMM(bs))} · ${formatMinutes(breakLen)}` : "None", e: "☕" },
                    { cls: "tile-yellow", t: "Weekly goal", v: `${hours} hours`, e: "🎯" },
                    { cls: "tile-lilac", t: "Focus subjects", v: focusNames.length ? focusNames.join(", ") : "None picked", e: "📚" },
                  ].map((c, i) => (
                    <li key={c.t} className={clsx("tile animate-fly flex items-center gap-3 p-4 text-left", c.cls)} style={{ ["--d" as string]: `${i * 110}ms`, ["--fx" as string]: `${i % 2 ? 60 : -60}px`, ["--fy" as string]: "50px", ["--fr" as string]: `${i % 2 ? 8 : -8}deg` }}>
                      <span className="text-2xl" aria-hidden>{c.e}</span>
                      <span className="min-w-0"><span className="block text-caption text-[var(--tile-fg-2)]">{c.t}</span><span className="block truncate text-h3">{c.v}</span></span>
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
                disabled={!canContinue}
                className={clsx(
                  "inline-flex min-h-12 items-center gap-2 rounded-full bg-gradient-to-r from-[#4fd8a8] to-[#9be8c8] px-7 text-body font-semibold text-[#06231a] transition-all duration-200 hover:scale-105 active:scale-95 disabled:pointer-events-none disabled:opacity-35",
                  canContinue && "animate-glow"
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
        </div>
      )}
    </Stage>
  );
}
