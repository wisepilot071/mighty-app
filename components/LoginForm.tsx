"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff, KeyRound } from "lucide-react";
import { Stage } from "@/components/onboarding/Stage";
import { Owl } from "@/components/Owl";
import { APP_NAME } from "@/components/Brand";

const BENEFITS = ["Reads your own courses, timetable and deadlines", "Puts your focus subjects first, every day", "Private to you. Nobody else can see your planner"];

const PRIVACY = [
  "Read-only: it can't change anything in your Nexus",
  "Your Nexus MCP token is encrypted before it is saved",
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

export function LoginForm() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: token.trim() }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't connect. Try again.");
      router.push(data.next ?? "/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't connect. Try again.");
      setBusy(false);
    }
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
          <form onSubmit={connect} className="nest-card p-6 sm:p-7 lg:-rotate-1">
            <h2 className="text-h1 font-extrabold text-ocean-ink" style={{ fontFamily: "var(--font-display)" }}>
              Connect your Nexus
            </h2>
            <label htmlFor="nexus-token" className="mt-4 block text-small font-bold text-ink">
              Your Nexus MCP token
            </label>
            <div className="relative mt-1.5">
              <KeyRound size={17} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-2" />
              <input
                id="nexus-token"
                name="nexus-token"
                type={show ? "text" : "password"}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                autoFocus
                placeholder="Paste your Nexus MCP token"
                aria-invalid={!!error}
                aria-describedby={error ? "token-error" : undefined}
                className="min-h-13 w-full rounded-2xl border-[3px] border-[#ecdcb8] bg-cream/60 py-3 pl-11 pr-12 text-body font-semibold text-ink outline-none transition-colors placeholder:font-normal placeholder:text-ink-2/60 focus:border-ocean focus:bg-white"
              />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide token" : "Show token"} className="absolute right-2 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-cream-2 hover:text-ink">
                {show ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
              </button>
            </div>
            {error && (
              <p id="token-error" role="alert" className="mt-3 rounded-xl bg-blush-soft px-3.5 py-2.5 text-small font-semibold text-[#a3243c]">
                {error}
              </p>
            )}

            <button type="submit" disabled={busy || token.trim().length < 20} className="btn-chunky mt-5 w-full">
              {busy ? "Checking with Nexus…" : "Connect"} {!busy && <ArrowRight size={19} aria-hidden />}
            </button>

            <details className="mt-4 text-small text-ink-2">
              <summary className="cursor-pointer select-none font-bold text-ocean hover:underline">Where do I find it?</summary>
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
