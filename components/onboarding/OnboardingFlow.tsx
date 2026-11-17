"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronLeft, Minus, Plus, RefreshCw, Rocket } from "lucide-react";
import clsx from "clsx";
import { Stage } from "@/components/onboarding/Stage";
import { Journey } from "@/components/onboarding/Journey";
import { DAY_MAX, DAY_MIN, DayTrack } from "@/components/onboarding/DayTrack";
import { StudyLoader } from "@/components/StudyLoader";
import { MASCOT_NAME } from "@/components/Brand";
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

const NEXUS_MESSAGES = ["Opening your Nexus", "Counting your courses", "Finding this term's timetable", "Spotting your deadlines", "Lining up your subjects"];
const BUILD_MESSAGES = ["Stacking up your books", "Pulling up chairs for your study group", "Hitting the books", "Putting your classes on the calendar", "Placing your focus subjects first"];

/** Starting points only: nothing is chosen for the student, they pick one (or their own) and fine-tune it. */
const PRESETS: { label: string; emoji: string; start: number; end: number }[] = [
  { label: "Early bird", emoji: "🌅", start: 6 * 60, end: 12 * 60 },
  { label: "Daytime", emoji: "☀️", start: 9 * 60, end: 18 * 60 },
  { label: "Evenings", emoji: "🌇", start: 17 * 60, end: 22 * 60 },
  { label: "Night owl", emoji: "🦉", start: 20 * 60, end: 23 * 60 + 45 },
];

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const snap = (v: number) => Math.round(v / 15) * 15;

const H2 = "text-center text-h1 font-extrabold text-ocean-ink";
const SUB = "mt-1 text-center text-small font-semibold text-ink-2";
const ROUND_BTN = "flex size-12 items-center justify-center rounded-full border-[3px] border-ocean bg-white text-ocean shadow-[0_3px_0_rgb(11_63_143/0.25)] transition-transform hover:scale-110 active:scale-90";

export function OnboardingFlow({ name }: { name: string }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"forward" | "back">("forward");
  const [subjects, setSubjects] = useState<SubjectRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [prio, setPrio] = useState<Record<string, Choice>>({});
  // each student chooses their own hours: nothing here is pre-filled from anyone else's routine
  const [windowChosen, setWindowChosen] = useState(false);
  const [preset, setPreset] = useState<string | null>(null);
  const [start, setStart] = useState(6 * 60);
  const [end, setEnd] = useState(23 * 60 + 45);
  const [breakChosen, setBreakChosen] = useState(false);
  const [breakOn, setBreakOn] = useState(false);
  const [breakStart, setBreakStart] = useState(6 * 60);
  const [breakLen, setBreakLen] = useState(30);
  const [hours, setHours] = useState(15);
  const [visible, setVisible] = useState(true);
  const [launch, setLaunch] = useState<{ x: number; y: number } | null>(null);
  const started = useRef(false);

  const first = name.split(" ")[0];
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
      subjects ? `Hi ${first}! I found ${subjects.length} course${subjects.length === 1 ? "" : "s"} for this term 📚` : `Hi ${first}! I'm ${MASCOT_NAME}. Reading your Nexus…`,
      "Which ones matter most right now? You decide.",
      "When are YOU free to study? Pick what fits, then fine-tune it.",
      "Want a protected break? Your call. Every owl needs snacks ☕",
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
            showInDirectory: visible,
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

  const canContinue = (step !== 0 || !!subjects) && !(step === 2 && (!windowChosen || windowError)) && !(step === 3 && !breakChosen);

  function pickPreset(p: { label: string; start: number; end: number } | null) {
    setPreset(p?.label ?? "own");
    setStart(p?.start ?? 6 * 60);
    setEnd(p?.end ?? 23 * 60 + 45);
    setWindowChosen(true);
  }

  function chooseBreak(on: boolean) {
    setBreakOn(on);
    setBreakChosen(true);
    // start the break in the middle of the student's own window; they move it from there
    if (on) setBreakStart(snap(start + (end - start - breakLen) / 2));
  }

  return (
    <Stage>
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 pb-10 pt-6">
        <Journey steps={STEPS} current={step} />
        <div key={guide} className="animate-pop mx-auto mt-5 max-w-md rounded-2xl rounded-tl-sm border-2 border-[#f0e2c6] bg-white px-4 py-2.5 text-center text-small font-bold text-ink shadow-[0_4px_0_#ecdcb8]" aria-live="polite">{guide}</div>

        <div key={step} className={clsx("mt-6 flex flex-1 flex-col", dir === "forward" ? "animate-step-forward" : "animate-step-back")}>
          <div className="nest-card p-5 sm:p-8">
            {/* courses */}
            {step === 0 && (
              <div>
                <h2 className={H2}>Your courses this term</h2>
                {!subjects && !loadError && (
                  <div className="py-2">
                    <StudyLoader compact messages={NEXUS_MESSAGES} />
                  </div>
                )}
                {loadError && (
                  <div className="py-8 text-center">
                    <p role="alert" className="mx-auto max-w-sm rounded-xl bg-blush-soft px-4 py-3 text-small font-semibold text-[#a3243c]">{loadError}</p>
                    <button onClick={() => { setLoadError(null); void readNexus(); }} className="btn-chunky mt-4 !min-h-11 !px-5 !text-small">
                      <RefreshCw size={15} aria-hidden /> Try again
                    </button>
                  </div>
                )}
                {subjects && (
                  <>
                    <p className={SUB}>Pulled straight from your Nexus. They refresh whenever you sync.</p>
                    {subjects.length === 0 ? (
                      <p className="mt-6 text-center text-small font-semibold text-ink-2">No courses found for the current term yet. You can still continue and add subjects yourself later.</p>
                    ) : (
                      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {subjects.map((s, i) => (
                          <li key={s.id} className="animate-fly" style={{ ["--d" as string]: `${i * 70}ms`, ["--fx" as string]: `${((i % 3) - 1) * 80}px`, ["--fy" as string]: `${60 + (i % 3) * 30}px`, ["--fr" as string]: `${(i % 2 ? 1 : -1) * (8 + i)}deg` }}>
                            <span
                              className={clsx("flex h-full min-h-28 flex-col items-center justify-center gap-2 rounded-[22px] border-[3px] p-3 text-center text-small font-extrabold text-ink transition-transform duration-200 hover:-translate-y-1 hover:rotate-0", i % 2 ? "rotate-[1.2deg]" : "-rotate-[1.2deg]")}
                              style={{ borderColor: s.color, backgroundColor: `${s.color}22` }}
                            >
                              <span className="flex size-11 items-center justify-center rounded-full bg-white shadow-[0_3px_0_rgb(0_0_0/0.08)]" style={{ color: s.color }}><SubjectIcon icon={s.icon} size={20} aria-hidden /></span>
                              {s.name}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="animate-rise mt-5 flex items-center justify-center gap-2 text-small font-extrabold text-leaf" style={{ ["--d" as string]: "900ms" }}>
                      <span className="flex size-5 items-center justify-center rounded-full bg-leaf text-white"><Check size={12} strokeWidth={4} aria-hidden /></span>
                      {subjects.length} subject{subjects.length === 1 ? "" : "s"} ready
                    </p>
                  </>
                )}
              </div>
            )}

            {/* priorities */}
            {step === 1 && (
              <div>
                <h2 className={H2}>What matters most right now?</h2>
                <p className={SUB}>Pick up to {MAX_FOCUS} focus subjects and mark any that need extra work. The planner puts them first, every day.</p>
                {(subjects ?? []).length === 0 ? (
                  <p className="mt-6 text-center text-small font-semibold text-ink-2">Nothing to choose yet. You can set priorities later in Settings.</p>
                ) : (
                  <ul className="mt-6 space-y-2.5">
                    {(subjects ?? []).map((s) => (
                      <li key={s.id} className="flex flex-col gap-2 rounded-2xl border-[3px] border-[#f3e7cc] bg-cream/50 p-3 sm:flex-row sm:items-center sm:justify-between">
                        <span className="flex min-w-0 items-center gap-2.5 text-small font-extrabold text-ink">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_2px_0_rgb(0_0_0/0.08)]" style={{ color: s.color }}><SubjectIcon icon={s.icon} size={17} aria-hidden /></span>
                          <span className="truncate">{s.name}</span>
                        </span>
                        <span role="radiogroup" aria-label={`Priority for ${s.name}`} className="flex shrink-0 gap-1 rounded-full bg-cream-2 p-1">
                          {CHOICES.map((c) => (
                            <button
                              key={c.value}
                              role="radio"
                              aria-checked={prio[s.id] === c.value}
                              title={c.hint}
                              onClick={() => choose(s.id, c.value)}
                              className={clsx(
                                "min-h-9 rounded-full px-3.5 text-caption font-extrabold transition-all duration-150",
                                prio[s.id] === c.value
                                  ? c.value === "P0"
                                    ? "bg-sun text-[#3b2a00] shadow-[0_3px_0_var(--sun-dark)]"
                                    : c.value === "P1"
                                      ? "bg-ocean text-white shadow-[0_3px_0_var(--ocean-dark)]"
                                      : "bg-white text-ink shadow-[0_3px_0_#e3d2ab]"
                                  : "text-ink-2 hover:bg-white/70"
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
                <p className="mt-4 text-center text-caption font-semibold text-ink-2">{focusCount} of {MAX_FOCUS} focus subjects chosen. You can change this any time in Settings.</p>
              </div>
            )}

            {/* window */}
            {step === 2 && (
              <div>
                <h2 className={H2}>Your study window</h2>
                <p className={SUB}>Nothing is ever scheduled outside it. We won&apos;t pretend you have more time than you do.</p>
                <div role="radiogroup" aria-label="When you study" className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {[...PRESETS, null].map((p) => {
                    const label = p?.label ?? "My own hours";
                    const on = preset === (p?.label ?? "own");
                    return (
                      <button
                        key={label}
                        role="radio"
                        aria-checked={on}
                        onClick={() => pickPreset(p)}
                        className={clsx("flex min-h-20 flex-col items-center justify-center gap-0.5 rounded-2xl border-[3px] px-2 py-2 text-center text-small font-extrabold transition-all", on ? "border-ocean bg-ocean text-white shadow-[0_3px_0_var(--ocean-dark)]" : "border-[#f0e2c6] bg-cream-2 text-ink hover:bg-white")}
                      >
                        <span className="text-xl" aria-hidden>{p?.emoji ?? "✏️"}</span>
                        {label}
                        <span className={clsx("text-caption font-semibold", on ? "text-white/85" : "text-ink-2")}>{p ? `${formatHHMMForDisplay(toHHMM(p.start))} – ${formatHHMMForDisplay(toHHMM(p.end))}` : "Set it below"}</span>
                      </button>
                    );
                  })}
                </div>
                {!windowChosen ? (
                  <p className="mt-5 text-center text-small font-semibold text-ink-2">Pick the one closest to your day. You can fine-tune it next, and change it any time in Settings.</p>
                ) : (
                <>
                <div className="mt-6"><DayTrack start={start} end={end} /></div>
                <div className="mt-4 grid gap-1 sm:grid-cols-2 sm:gap-6">
                  <label className="block">
                    <span className="flex items-baseline justify-between text-small font-bold text-ink"><span>🌅 Day starts</span><span className="text-meta font-extrabold text-ocean-ink">{formatHHMMForDisplay(toHHMM(start))}</span></span>
                    <input type="range" className="day-range" min={DAY_MIN} max={20 * 60} step={15} value={start} onChange={(e) => setStart(snap(Number(e.target.value)))} aria-label="Day starts" />
                  </label>
                  <label className="block">
                    <span className="flex items-baseline justify-between text-small font-bold text-ink"><span>🌙 Day ends</span><span className="text-meta font-extrabold text-ocean-ink">{formatHHMMForDisplay(toHHMM(end))}</span></span>
                    <input type="range" className="day-range" style={{ ["--thumb" as string]: "#e5455f" }} min={DAY_MIN + 60} max={DAY_MAX} step={15} value={end} onChange={(e) => setEnd(Math.min(snap(Number(e.target.value)), 1439))} aria-label="Day ends" />
                  </label>
                </div>
                <p className="text-center text-small font-semibold text-ink-2">
                  That&apos;s <span className="text-h3 font-extrabold text-ocean-ink"><CountUp value={Math.max(0, windowMin)} kind="minutes" /></span> a day of real study time.
                </p>
                {windowError && <p role="alert" className="mx-auto mt-2 max-w-sm rounded-xl bg-blush-soft px-3 py-2 text-center text-caption font-semibold text-[#a3243c]">{windowError}</p>}
                </>
                )}

                <div className="mt-6 flex items-center justify-center gap-5 border-t-[3px] border-dashed border-[#f0e2c6] pt-5">
                  <button onClick={() => setHours((h) => Math.max(3, h - 1))} aria-label="Fewer weekly hours" className={ROUND_BTN}><Minus size={18} aria-hidden /></button>
                  <div className="text-center">
                    <p key={hours} className="animate-pop text-display font-black tabular text-ocean-ink" style={{ fontFamily: "var(--font-display)" }}>{hours}<span className="text-h2 text-ink-2">h</span></p>
                    <p className="text-caption font-semibold text-ink-2">weekly goal. Realistic beats ambitious.</p>
                  </div>
                  <button onClick={() => setHours((h) => Math.min(40, h + 1))} aria-label="More weekly hours" className={ROUND_BTN}><Plus size={18} aria-hidden /></button>
                </div>
              </div>
            )}

            {/* break */}
            {step === 3 && (
              <div>
                <h2 className={H2}>Protect a break</h2>
                <p className={SUB}>This time stays yours. Study is never placed in it.</p>
                <div className="mt-6"><DayTrack start={start} end={end} breakStart={breakOn ? bs : undefined} breakEnd={breakOn ? bs + breakLen : undefined} /></div>
                <div role="radiogroup" aria-label="Protected break" className="mt-4 flex flex-wrap justify-center gap-2">
                  {([[true, "☕ Yes, protect a break"], [false, "No break for me"]] as const).map(([v, label]) => (
                    <button
                      key={String(v)}
                      role="radio"
                      aria-checked={breakChosen && breakOn === v}
                      onClick={() => chooseBreak(v)}
                      className={clsx("min-h-11 rounded-full border-[3px] px-5 text-small font-extrabold transition-all", breakChosen && breakOn === v ? "border-leaf bg-leaf text-white shadow-[0_3px_0_rgb(0_0_0/0.15)]" : "border-[#f0e2c6] bg-cream-2 text-ink hover:bg-white")}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {breakOn && (
                  <div className="animate-enter mt-3 grid gap-1 sm:grid-cols-2 sm:gap-6">
                    <label className="block">
                      <span className="flex items-baseline justify-between text-small font-bold text-ink"><span>☕ Starts</span><span className="text-meta font-extrabold text-ocean-ink">{formatHHMMForDisplay(toHHMM(bs))}</span></span>
                      <input type="range" className="day-range" style={{ ["--thumb" as string]: "#17b26a" }} min={start} max={Math.max(start, end - breakLen)} step={15} value={bs} onChange={(e) => setBreakStart(snap(Number(e.target.value)))} aria-label="Break starts" />
                    </label>
                    <label className="block">
                      <span className="flex items-baseline justify-between text-small font-bold text-ink"><span>⏳ Length</span><span className="text-meta font-extrabold text-ocean-ink">{formatMinutes(breakLen)}</span></span>
                      <input type="range" className="day-range" style={{ ["--thumb" as string]: "#ffb800" }} min={15} max={90} step={15} value={breakLen} onChange={(e) => setBreakLen(Number(e.target.value))} aria-label="Break length" />
                    </label>
                  </div>
                )}
              </div>
            )}

            {/* launch */}
            {step === 4 && (
              <div className="text-center">
                <h2 className="text-h1 font-extrabold text-ocean-ink">You&apos;re all set, {first} 🚀</h2>
                <p className={SUB}>Your first plan gets built from the time you actually have.</p>
                <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                  {[
                    { cls: "tile-mint", t: "Study window", v: `${formatHHMMForDisplay(toHHMM(start))} – ${formatHHMMForDisplay(toHHMM(end))}`, e: "🌅" },
                    { cls: "tile-pink", t: "Protected break", v: breakOn ? `${formatHHMMForDisplay(toHHMM(bs))} · ${formatMinutes(breakLen)}` : "None", e: "☕" },
                    { cls: "tile-yellow", t: "Weekly goal", v: `${hours} hours`, e: "🎯" },
                    { cls: "tile-lilac", t: "Focus subjects", v: focusNames.length ? focusNames.join(", ") : "None picked", e: "📚" },
                  ].map((c, i) => (
                    <li key={c.t} className={clsx("tile animate-fly flex items-center gap-3 p-4 text-left", c.cls)} style={{ ["--d" as string]: `${i * 110}ms`, ["--fx" as string]: `${i % 2 ? 60 : -60}px`, ["--fy" as string]: "50px", ["--fr" as string]: `${i % 2 ? 8 : -8}deg` }}>
                      <span className="text-2xl" aria-hidden>{c.e}</span>
                      <span className="min-w-0"><span className="block text-caption font-semibold text-[var(--tile-fg-2)]">{c.t}</span><span className="block truncate text-h3 font-extrabold">{c.v}</span></span>
                    </li>
                  ))}
                </ul>
                <button
                  role="switch"
                  aria-checked={visible}
                  onClick={() => setVisible((v) => !v)}
                  className="mx-auto mt-5 flex w-full max-w-md items-center gap-3 rounded-2xl border-[3px] border-[#f0e2c6] bg-cream-2 px-4 py-3 text-left transition-colors hover:bg-white"
                >
                  <span className={clsx("relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300", visible ? "bg-leaf" : "bg-[#d9c9a6]")}>
                    <span className={clsx("absolute top-0.5 size-6 rounded-full bg-white shadow transition-all duration-300", visible ? "left-[1.5rem]" : "left-0.5")} />
                  </span>
                  <span>
                    <span className="block text-small font-extrabold text-ink">Study with friends</span>
                    <span className="block text-caption font-semibold text-ink-2">Let classmates find me by name and invite me to study together. Only my name is shown. You can change this in Settings.</span>
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* controls */}
          <div className="mt-6 flex items-center justify-between gap-3">
            <button onClick={() => go(step - 1)} disabled={step === 0} className="inline-flex min-h-12 items-center gap-1 rounded-full px-4 text-small font-extrabold text-ink-2 transition-colors hover:bg-cream-2 hover:text-ink disabled:pointer-events-none disabled:opacity-0">
              <ChevronLeft size={17} aria-hidden /> Back
            </button>
            {step < 4 ? (
              <button onClick={() => { if (step === 2) setBreakStart((b) => Math.max(start, Math.min(b, end - breakLen))); go(step + 1); }} disabled={!canContinue} className="btn-chunky">
                Continue <ArrowRight size={18} aria-hidden />
              </button>
            ) : (
              <button onClick={finish} disabled={!!launch} className="btn-chunky-sun !min-h-14 !px-8">
                <Rocket size={19} aria-hidden /> Start StudyNest
              </button>
            )}
          </div>
        </div>
      </div>

      {/* liftoff: a circle of colour grows from the button, then the study scenes keep you company */}
      {launch && (
        <div
          className="animate-launch fixed inset-0 z-[200] overflow-y-auto bg-cream"
          style={{ ["--lx" as string]: `${launch.x}px`, ["--ly" as string]: `${launch.y}px` }}
        >
          <Stage>
            <div className="flex min-h-screen items-center justify-center px-4 py-10">
              <StudyLoader title="Building your first plan" messages={BUILD_MESSAGES} />
            </div>
          </Stage>
        </div>
      )}
    </Stage>
  );
}

