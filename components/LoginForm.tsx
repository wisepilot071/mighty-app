"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { Stage } from "@/components/onboarding/Stage";

const PRIVACY = [
  { icon: ShieldCheck, title: "Read-only", text: "The token can only read your Nexus data. Mighty can't change anything in your account." },
  { icon: UserRound, title: "Only yours", text: "Your planner is private to you. Nobody else can open it, and you never see anyone else's." },
  { icon: Lock, title: "Stored encrypted", text: "Your token is encrypted before it is saved, and never shown again." },
  { icon: Trash2, title: "Yours to remove", text: "Disconnect or delete your account in Settings and everything is erased." },
];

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
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center gap-10 px-4 py-10 lg:flex-row lg:items-center lg:gap-14">
        <div className="max-w-md text-center lg:text-left">
          <span className="animate-bob inline-block">
            <Image src="/logo.jpg" alt="Mighty App mascot" width={96} height={96} priority className="size-24 rounded-full ring-4 ring-[#ffe14d] shadow-[0_0_50px_rgb(255_225_77/0.45)]" />
          </span>
          <h1 className="mt-5 text-[clamp(2.2rem,8vw,3.6rem)] font-semibold uppercase leading-none tracking-[0.06em]" style={{ fontFamily: "var(--font-display)" }}>
            Mighty App
          </h1>
          <p className="mt-4 text-body text-white/75">Know what to study. Know when to study it. Never lose what you learned.</p>
          <p className="mt-3 text-small text-white/60">Connect your Nexus once. Mighty reads your own courses, timetable and deadlines and builds a planner that is only yours.</p>
        </div>

        <div className="w-full max-w-md">
          <form onSubmit={connect} className="rounded-[32px] border border-white/10 bg-white/[0.06] p-6 backdrop-blur-xl sm:p-7">
            <h2 className="text-h2">Connect your Nexus</h2>
            <label htmlFor="nexus-token" className="mt-4 block text-small text-white/70">
              Your Nexus token
            </label>
            <div className="relative mt-1.5">
              <KeyRound size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/45" />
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
                placeholder="mesa_pat_…"
                aria-invalid={!!error}
                aria-describedby={error ? "token-error" : undefined}
                className="min-h-12 w-full rounded-2xl border border-white/15 bg-black/25 py-3 pl-10 pr-12 text-small text-white outline-none transition-colors placeholder:text-white/35 focus:border-[#4fd8a8]"
              />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide token" : "Show token"} className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white">
                {show ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
              </button>
            </div>
            {error && (
              <p id="token-error" role="alert" className="mt-2 text-caption text-[#ff9aa2]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || token.trim().length < 20}
              className="group relative mt-5 inline-flex min-h-13 w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-[#4fd8a8] to-[#ffd24d] px-7 text-body font-semibold text-[#06231a] shadow-[0_10px_40px_rgb(79_216_168/0.35)] transition-transform duration-200 hover:scale-[1.02] active:scale-95 disabled:pointer-events-none disabled:opacity-40"
            >
              {busy ? "Checking with Nexus…" : "Connect"} {!busy && <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden />}
            </button>

            <details className="mt-4 text-small text-white/70">
              <summary className="cursor-pointer select-none text-white/85 underline-offset-2 hover:underline">Where do I get a token?</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-caption text-white/65">
                <li>
                  Open{" "}
                  <a href="https://students.mesaschool.co.in" target="_blank" rel="noreferrer noopener" className="text-[#4fd8a8] underline">
                    Nexus
                  </a>{" "}
                  and sign in.
                </li>
                <li>Create a personal access token, the same kind you would use to connect an AI assistant to Nexus.</li>
                <li>Paste it above. It starts with <span className="font-mono">mesa_pat_</span>.</li>
              </ol>
            </details>
          </form>

          <ul className="mt-5 grid gap-3 sm:grid-cols-2" aria-label="How your data is handled">
            {PRIVACY.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                <p className="flex items-center gap-2 text-small font-medium text-white">
                  <Icon size={15} className="text-[#4fd8a8]" aria-hidden /> {title}
                </p>
                <p className="mt-1 text-caption text-white/60">{text}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-center text-caption text-white/45">Questions you ask the Study Copilot are sent to Google Gemini to be answered.</p>
        </div>
      </div>
    </Stage>
  );
}
