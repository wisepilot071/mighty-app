"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, ShieldCheck } from "lucide-react";
import { Button, Card } from "../ui";
import { useToast } from "../Toast";

/**
 * The recovery code: a forgotten password is reset with the student ID and this code, never the Nexus token again.
 * The code is only ever shown right after it is made.
 */
export function RecoveryCard({ hasCode }: { hasCode: boolean }) {
  const toast = useToast();
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [made, setMade] = useState(hasCode);

  async function makeNew() {
    setBusy(true);
    try {
      const res = await fetch("/api/account/recovery", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.recoveryCode) throw new Error(data.error ?? "Try again.");
      setCode(data.recoveryCode);
      setCopied(false);
      setMade(true);
      toast.success("New recovery code ready", "Save it somewhere safe. Any older code no longer works.");
    } catch (e) {
      toast.error("Couldn't make a code", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      toast.error("Couldn't copy", "Press and hold the code to copy it.");
    }
  }

  return (
    <Card padding="lg" id="recovery">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent"><ShieldCheck size={18} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 className="section-title text-h3">Forgot-password recovery code</h2>
          <p className="mt-0.5 text-small text-fg-2">
            If you forget your password, your student ID and this code are all you need to set a new one. No Nexus token.
          </p>
          {code ? (
            <div className="mt-4 space-y-2">
              <p className="animate-tile select-all rounded-2xl border-2 border-dashed border-accent bg-accent-soft px-4 py-3 text-center font-mono text-h2 font-black tracking-[0.12em]">{code}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={copy}>{copied ? <><Check size={14} aria-hidden /> Copied</> : <><Copy size={14} aria-hidden /> Copy code</>}</Button>
                <p className="text-caption text-fg-3">Shown only now. Take a screenshot or save it in your notes.</p>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button onClick={makeNew} loading={busy}>
                <KeyRound size={15} aria-hidden /> {made ? "Make a new code" : "Make my recovery code"}
              </Button>
              <p className="text-caption text-fg-3">{made ? "You already have one. A new code replaces it." : "You don't have one yet. It takes a second."}</p>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
