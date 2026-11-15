"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff, IdCard, KeyRound, Lock } from "lucide-react";
import clsx from "clsx";
import { Stage } from "@/components/onboarding/Stage";
import { Owl } from "@/components/Owl";
import { APP_NAME } from "@/components/Brand";

const BENEFITS = ["Reads your own courses, timetable and deadlines", "Puts your focus subjects first, every day", "Private to you. Nobody else can see your planner"];

const PRIVACY = [
  "Read-only: it can't change anything in your Nexus",
  "Your Nexus MCP token is asked once, then encrypted and saved",
  "Only you can open your planner",
  "Disconnect or delete everything in Settings",
];

function Tick({ className = "" }: { className?: string }) {
  return (
    <span className={`flex size-6 shrink-0 items-center justify-center rounded-full bg-leaf text-white ${className}`} aria-hidden>
      <Check size={14} strokeWidth={4} />
    </span>
  );
}

const INPUT =
  "min-h-13 w-full rounded-2xl border-[3px] border-[#ecdcb8] bg-cream/60 py-3 pl-11 pr-12 text-body font-semibold text-ink outline-none transition-colors placeholder:font-normal placeholder:text-ink-2/60 focus:border-ocean focus:bg-white";

type Mode = "login" | "first" | "reset";

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // "First time" and "Forgot password" are the same check: the Nexus MCP token proves who you are
  const first = mode !== "login";
  const reset = mode === "reset";
  const ready = id.trim().length >= 3 && password.length >= (first ? 8 : 1) && (!first || token.trim().length >= 20);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(first ? "/api/auth/connect" : "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(first ? { id: id.trim(), password, token: token.trim() } : { id: id.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't sign you in. Try again.");
      router.push(data.next ?? "/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't sign you in. Try again.");
      setBusy(false);
    }
  }

  function pick(m: Mode) {
    setMode(m);
    setError(null);
  }

  return (
    <Stage>
      <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <section className="text-center lg:text-left">
          <span className="animate-bob inline-block drop-shadow-[0_10px_14px_rgb(255_184_0/0.35)]">
            <Owl size={120} label="Nesty the owl" />
          </span>
          <p className="mt-4">
            <span className="inline-block rounded-full bg-sun px-3.5 py-1 text-caption font-extrabold uppercase tracking-wider text-[#3b2a00]">For Mesa students</span>
          </p>
          <h1 className="mt-3 text-[clamp(2.8rem,8vw,4.8rem)] font-black leading-none tracking-tight text-ocean-ink" style={{ fontFamily: "var(--font-display)" }}>
            {APP_NAME}
          </h1>
          <p className="mx-auto mt-4 max-w-md text-body font-semibold text-ink lg:mx-0">Know what to study, and when. Never lose what you learned.</p>
          <ul className="mx-auto mt-6 max-w-md space-y-3 text-left lg:mx-0">
            {BENEFITS.map((b) => (
              <li key={b} className="flex items-center gap-3 text-body font-semibold text-ink">
                <Tick /> {b}
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto w-full max-w-md">
          <form onSubmit={submit} className="nest-card p-6 sm:p-7 lg:-rotate-1">
            <div role="tablist" aria-label="Sign in" className="grid grid-cols-2 gap-1 rounded-2xl bg-cream-2 p-1">
              {([["login", "Log in"], ["first", "First time"]] as const).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m || (m === "first" && reset)}
                  onClick={() => pick(m)}
                  className={clsx("min-h-11 rounded-xl text-small font-extrabold transition-colors", mode === m || (m === "first" && reset) ? "bg-white text-ocean-ink shadow-[0_2px_0_rgb(0_0_0/0.08)]" : "text-ink-2 hover:text-ink")}
                >
                  {label}
                </button>
              ))}
            </div>

            <h2 className="mt-5 text-h1 font-extrabold text-ocean-ink" style={{ fontFamily: "var(--font-display)" }}>
              {reset ? "Reset your password" : first ? "Set up your planner" : "Welcome back"}
            </h2>
            <p className="mt-1 text-small font-semibold text-ink-2">
              {reset
                ? "Prove it's you with your Nexus MCP token, then choose a new password. Your plan, notes and friends stay exactly as they are."
                : first
                  ? "Your Nexus MCP token is needed only this once. After this, your ID and password are enough."
                  : "Your student ID and password. No token needed."}
            </p>

            <label htmlFor="student-id" className="mt-4 block text-small font-bold text-ink">
              Student ID
            </label>
            <div className="relative mt-1.5">
              <IdCard size={17} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-2" />
              <input id="student-id" name="username" type="text" value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" autoCapitalize="off" autoCorrect="off" spellCheck={false} autoFocus placeholder="Mesa email or enrolment number" className={INPUT} />
            </div>

            <label htmlFor="password" className="mt-4 block text-small font-bold text-ink">
              {reset ? "New password" : first ? "Choose a password" : "Password"}
            </label>
            <div className="relative mt-1.5">
              <Lock size={17} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-2" />
              <input id="password" name="password" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={first ? "new-password" : "current-password"} placeholder={first ? "At least 8 characters" : "Your password"} className={INPUT} />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-cream-2 hover:text-ink">
                {show ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
              </button>
            </div>

            {!first && (
              <p className="mt-2 text-right">
                <button type="button" onClick={() => pick("reset")} className="text-small font-bold text-ocean hover:underline">
                  Forgot password?
                </button>
              </p>
            )}

            {first && (
              <>
                <label htmlFor="nexus-token" className="mt-4 block text-small font-bold text-ink">
                  Your Nexus MCP token
                </label>
                <div className="relative mt-1.5">
                  <KeyRound size={17} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-2" />
                  <input id="nexus-token" name="nexus-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="Paste your Nexus MCP token" className={INPUT} />
                </div>
              </>
            )}

            {error && (
              <p id="login-error" role="alert" className="mt-3 rounded-xl bg-blush-soft px-3.5 py-2.5 text-small font-semibold text-[#a3243c]">
                {error}
              </p>
            )}

            <button type="submit" disabled={busy || !ready} className="btn-chunky mt-5 w-full">
              {busy ? (first ? "Checking with Nexus…" : "Signing in…") : reset ? "Set new password" : first ? "Connect and start" : "Log in"} {!busy && <ArrowRight size={19} aria-hidden />}
            </button>

            {reset && (
              <p className="mt-4 text-small text-ink-2">
                Remembered it?{" "}
                <button type="button" onClick={() => pick("login")} className="font-bold text-ocean hover:underline">
                  Back to Log in
                </button>
                . Setting a new password signs you out on your other devices.
              </p>
            )}
            {first ? (
              <details className="mt-4 text-small text-ink-2">
                <summary className="cursor-pointer select-none font-bold text-ocean hover:underline">Where do I find the token?</summary>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-caption">
                  <li>
                    Open{" "}
                    <a href="https://students.mesaschool.co.in" target="_blank" rel="noreferrer noopener" className="font-bold text-ocean underline">
                      Nexus
                    </a>{" "}
                    and sign in.
                  </li>
                  <li>
                    Find the <span className="font-bold">Nexus MCP</span> card (&ldquo;Connect Nexus with Claude, ChatGPT &amp; Gemini&rdquo;) and open it.
                  </li>
                  <li>Copy your token from there and paste it above.</li>
                </ol>
              </details>
            ) : (
              <p className="mt-4 text-small text-ink-2">
                New here?{" "}
                <button type="button" onClick={() => pick("first")} className="font-bold text-ocean hover:underline">
                  Use First time
                </button>{" "}
                with your Nexus MCP token.
              </p>
            )}
          </form>

          <div className="mt-5 rounded-[24px] border-[3px] border-sun bg-sun-soft p-5 lg:rotate-1">
            <p className="text-small font-extrabold uppercase tracking-wider text-[#8a5f00]">How your Nexus MCP token is handled</p>
            <ul className="mt-3 space-y-2.5">
              {PRIVACY.map((p) => (
                <li key={p} className="flex items-center gap-3 text-small font-semibold text-ink">
                  <Tick className="!size-5" /> {p}
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-4 text-center text-caption text-ink-2">Questions you ask the study copilot are sent to Google Gemini to be answered.</p>
        </section>
      </div>
    </Stage>
  );
}
