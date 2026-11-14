"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, LogOut, RefreshCw, ShieldAlert, Unplug } from "lucide-react";
import { Button, Card, Field, Input } from "../ui";
import { useToast } from "../Toast";

export interface ConnectionInfo {
  connected: boolean;
  lastSync: string | null;
  term: string | null;
  program: string | null;
  slug: string;
}

async function post(url: string, body?: unknown, method = "POST") {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
  return data;
}

/** The student's Nexus connection and their data: sync, change or remove the token, sign out, delete everything. */
export function ConnectionCard({ info }: { info: ConnectionInfo }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [newToken, setNewToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      toast.error("That didn't work", err instanceof Error ? err.message : "Try again.");
    } finally {
      setBusy(null);
    }
  }

  const sync = () =>
    run("sync", async () => {
      const r = await post("/api/mesa/sync");
      toast.success("Synced with Nexus", `${r.eventsAdded} upcoming classes, ${r.tasksAdded} new task${r.tasksAdded === 1 ? "" : "s"}.`);
      router.refresh();
    });

  const replaceToken = () =>
    run("token", async () => {
      await post("/api/auth/connect", { token: newToken.trim() });
      setNewToken("");
      toast.success("Nexus MCP token updated");
      router.refresh();
    });

  const disconnect = () =>
    run("disconnect", async () => {
      await post("/api/account/disconnect");
      toast.success("Nexus disconnected", "Your Nexus MCP token was removed. Your planner data stays.");
      router.refresh();
    });

  const signOut = () =>
    run("signout", async () => {
      await post("/api/auth/logout");
      try {
        window.localStorage.removeItem(`mighty_chat_${info.slug}`);
      } catch {
        /* nothing stored */
      }
      router.push("/login");
      router.refresh();
    });

  const deleteAll = () =>
    run("delete", async () => {
      await post("/api/account", { confirm: confirmText }, "DELETE");
      try {
        window.localStorage.removeItem(`mighty_chat_${info.slug}`);
      } catch {
        /* nothing stored */
      }
      router.push("/login");
      router.refresh();
    });

  return (
    <>
      <Card padding="lg">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-[var(--tile-mint)] text-[var(--tile-fg)]"><RefreshCw size={18} aria-hidden /></span>
          <div>
            <h2 className="text-h2">Nexus connection</h2>
            <p className="text-small text-fg-2">
              {info.connected ? "Connected. StudyNest reads only your own Nexus data." : "Not connected. Add your Nexus MCP token to load your courses and timetable."}
            </p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-small sm:grid-cols-3">
          <div><dt className="text-caption text-fg-3">Last synced</dt><dd className="font-medium">{info.lastSync ?? "Not yet"}</dd></div>
          <div><dt className="text-caption text-fg-3">Term</dt><dd className="font-medium">{info.term ?? "Unknown"}</dd></div>
          <div className="col-span-2 sm:col-span-1"><dt className="text-caption text-fg-3">Programme</dt><dd className="truncate font-medium">{info.program ?? "Unknown"}</dd></div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={sync} loading={busy === "sync"} disabled={!info.connected || !!busy}>
            <RefreshCw size={14} aria-hidden /> Sync now
          </Button>
          {info.connected && (
            <Button variant="danger" onClick={disconnect} loading={busy === "disconnect"} disabled={!!busy}>
              <Unplug size={14} aria-hidden /> Disconnect Nexus
            </Button>
          )}
        </div>

        <div className="mt-5 border-t border-border pt-4">
          <Field label={info.connected ? "Replace your Nexus MCP token" : "Add your Nexus MCP token"} htmlFor="new-token" hint="Copy it from the Nexus MCP card in Nexus. A token always opens the account it belongs to.">
            <div className="flex gap-2">
              <Input id="new-token" type={showToken ? "text" : "password"} value={newToken} onChange={(e) => setNewToken(e.target.value)} placeholder="Paste your Nexus MCP token" autoComplete="off" spellCheck={false} />
              <Button variant="secondary" onClick={() => setShowToken((s) => !s)} type="button" aria-label={showToken ? "Hide token" : "Show token"}><KeyRound size={14} aria-hidden /></Button>
            </div>
          </Field>
          <Button className="mt-3" variant="secondary" onClick={replaceToken} loading={busy === "token"} disabled={newToken.trim().length < 20 || !!busy}>Save token</Button>
        </div>
      </Card>

      <Card padding="lg">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-[var(--tile-pink)] text-[var(--tile-fg)]"><ShieldAlert size={18} aria-hidden /></span>
          <div>
            <h2 className="text-h2">Your data</h2>
            <p className="text-small text-fg-2">Your planner is private to you. Nobody else can see it, and you can erase it any time.</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={signOut} loading={busy === "signout"} disabled={!!busy}><LogOut size={14} aria-hidden /> Sign out</Button>
          {!confirming && <Button variant="danger" onClick={() => setConfirming(true)} disabled={!!busy}>Delete my account and data</Button>}
        </div>
        {confirming && (
          <div className="animate-enter mt-4 rounded-2xl border border-danger/30 bg-danger/5 p-4">
            <p className="text-small font-medium text-fg">This permanently erases your planner, tasks, calendar, notes and your saved Nexus MCP token. It can&apos;t be undone.</p>
            <Field label="Type DELETE to confirm" htmlFor="confirm-delete">
              <Input id="confirm-delete" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" placeholder="DELETE" />
            </Field>
            <div className="mt-3 flex gap-2">
              <Button variant="danger" onClick={deleteAll} loading={busy === "delete"} disabled={confirmText !== "DELETE" || !!busy}>Erase everything</Button>
              <Button variant="ghost" onClick={() => { setConfirming(false); setConfirmText(""); }} disabled={!!busy}>Cancel</Button>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
