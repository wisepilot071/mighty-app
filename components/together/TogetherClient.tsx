"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Clock, EyeOff, Search, UserPlus, Users, X } from "lucide-react";
import clsx from "clsx";
import type { BuddyLink, Person, TogetherState } from "@/lib/together";
import { Button, Card, EmptyState, PageHeader, SectionHeader } from "../ui";
import { Mascot } from "../dash/Mascot";
import { Owl } from "../Owl";
import { useToast } from "../Toast";
import { celebrate } from "../dash/fx";

const FOCUS = [15, 25, 45, 60];
const COLORS = ["#0ea5e9", "#f59e0b", "#db2777", "#17b26a", "#7c3aed", "#ea580c", "#1060c9", "#e5455f"];

async function call<T = Record<string, unknown>>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Something went wrong.");
  return data as T;
}

/** A coloured circle with the first letter of a name. Only a name is ever shared, so there are no photos here. */
function Initial({ name, size = 40 }: { name: string; size?: number }) {
  const color = COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center rounded-full font-extrabold text-white shadow-[0_2px_0_rgb(0_0_0/0.15)]" style={{ width: size, height: size, background: color, fontSize: size * 0.42 }}>
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

function Dot({ online }: { online: boolean }) {
  return <span role="img" aria-label={online ? "online now" : "offline"} className={clsx("inline-block size-2.5 rounded-full ring-2 ring-white", online ? "animate-glow bg-leaf" : "bg-[#cfc7b4]")} />;
}

function Row({ name, online, sub, children }: { name: string; online?: boolean; sub?: string; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl border-2 border-border bg-surface px-3 py-2.5">
      <Initial name={name} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-small font-bold">
          <span className="truncate">{name}</span>
          {online !== undefined && <Dot online={online} />}
        </span>
        {sub && <span className="block text-caption text-fg-3">{sub}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-2">{children}</span>
    </li>
  );
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export function TogetherClient({ initial }: { initial: TogetherState }) {
  const toast = useToast();
  const [data, setData] = useState(initial);
  const [offset, setOffset] = useState(() => Date.parse(initial.serverNow) - Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(25);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[] | null>(null);
  const celebrated = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await call<TogetherState>("GET", "/api/together");
      setData(next);
      setOffset(Date.parse(next.serverNow) - Date.now());
    } catch {
      /* the next poll will try again */
    }
  }, []);

  // keep the page live: poll every few seconds while it is visible
  useEffect(() => {
    const poll = () => document.visibilityState === "visible" && void refresh();
    const id = window.setInterval(poll, 6000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refresh]);

  // tick the countdown
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // search by name, a moment after the last keystroke
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const id = window.setTimeout(async () => {
      try {
        const r = await call<{ people: Person[] }>("GET", `/api/together/search?q=${encodeURIComponent(q)}`);
        if (!cancelled) setResults(r.people);
      } catch (err) {
        if (!cancelled) toast.error("Couldn't search", err instanceof Error ? err.message : "Try again.");
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [query, toast]);

  async function act(key: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(key);
    try {
      await fn();
      if (done) toast.success(done);
      await refresh();
      if (query.trim().length >= 2) setResults((await call<{ people: Person[] }>("GET", `/api/together/search?q=${encodeURIComponent(query.trim())}`)).people);
    } catch (err) {
      toast.error("That didn't work", err instanceof Error ? err.message : "Try again.");
    } finally {
      setBusy(null);
    }
  }

  const session = data.session;
  const remaining = session ? Date.parse(session.endsAt) - (now + offset) : 0;
  const finished = !!session && remaining <= 0;
  useEffect(() => {
    if (session && finished && celebrated.current !== session.id) {
      celebrated.current = session.id;
      celebrate({ x: window.innerWidth / 2, y: window.innerHeight / 3 }, { count: 50, emoji: ["⭐", "🎉", "📚", "✨"] });
    }
  }, [session, finished]);

  const inviteButton = (p: Person) => {
    const incoming = data.incoming.find((l) => l.handle === p.handle);
    if (p.state === "buddy") return <span className="flex items-center gap-1 text-caption font-extrabold text-leaf"><Check size={14} aria-hidden /> Buddies</span>;
    if (p.state === "invited") return <span className="text-caption font-bold text-fg-3">Invite sent</span>;
    if (p.state === "invites-you" && incoming)
      return (
        <Button size="sm" loading={busy === `acc-${incoming.linkId}`} onClick={() => act(`acc-${incoming.linkId}`, () => call("POST", `/api/together/links/${incoming.linkId}`, { action: "accept" }), `You and ${p.name} are study buddies`)}>
          Accept
        </Button>
      );
    return (
      <Button size="sm" loading={busy === `inv-${p.handle}`} onClick={() => act(`inv-${p.handle}`, () => call("POST", "/api/together/invite", { handle: p.handle }), `Invite sent to ${p.name}`)}>
        <UserPlus size={14} aria-hidden /> Invite
      </Button>
    );
  };

  const onlineBuddies = data.buddies.filter((b) => b.online);
  const lines = [
    session ? `You're studying with ${session.buddyName}. Keep going!` : "Studying with a friend makes it easier to start.",
    data.incoming.length ? `${data.incoming.length} invite${data.incoming.length === 1 ? " is" : "s are"} waiting for you.` : "Invite a classmate and pick a focus time together.",
    "Only names are shared here. Your courses, marks and plans stay private.",
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageHeader title="Study together" emoji="🤝" description="See who is on StudyNest, invite a friend, and focus side by side." />
      <Mascot lines={lines} />

      {!data.showInDirectory && (
        <Card variant="flat" className="flex items-start gap-3 !border-sun/60 !bg-sun-soft/50">
          <EyeOff size={18} className="mt-0.5 shrink-0 text-[#8a5f00]" aria-hidden />
          <p className="text-small text-fg-2">
            You&apos;re hidden, so classmates can&apos;t find you. Your study buddies can still see when you&apos;re online.{" "}
            <Link href="/settings" className="font-bold text-accent underline">Change this in Settings</Link>
          </p>
        </Card>
      )}

      {/* the shared timer */}
      {session && (
        <section aria-label="Shared study session" className="tile tile-yellow animate-tile relative overflow-hidden p-6 text-center">
          <p className="text-small font-extrabold uppercase tracking-wider text-[var(--tile-fg-2)]">{finished ? "Session complete" : "Studying together"}</p>
          <div className="mt-3 flex items-end justify-center gap-6">
            <span className="animate-bob"><Owl size={64} /></span>
            <p className="tabular text-[clamp(3rem,12vw,4.5rem)] font-black leading-none" style={{ fontFamily: "var(--font-display)" }} aria-live="off">{finished ? "00:00" : mmss(remaining)}</p>
            <span className="animate-bob" style={{ animationDelay: "0.4s" }}><Owl size={64} /></span>
          </div>
          <p className="mt-3 text-h3 font-extrabold">{finished ? `Great focus with ${session.buddyName}! 🎉` : `${session.focusMinutes}-minute focus with ${session.buddyName}`}</p>
          <p className="mt-1 text-small text-[var(--tile-fg-2)]">
            {session.iJoined ? "You're in ✓" : "You haven't joined yet"} · {session.buddyJoined ? `${session.buddyName} is in ✓` : `waiting for ${session.buddyName}…`}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {!session.iJoined && !finished && (
              <Button loading={busy === "join"} onClick={() => act("join", () => call("POST", `/api/together/session/${session.id}`, { action: "join" }), "You're in!")}>Join in</Button>
            )}
            <Button variant={finished ? "primary" : "secondary"} loading={busy === "end"} onClick={() => act("end", () => call("POST", `/api/together/session/${session.id}`, { action: "end" }))}>
              {finished ? "Done" : "End session"}
            </Button>
          </div>
        </section>
      )}

      {/* invites waiting for you */}
      {data.incoming.length > 0 && (
        <section aria-label="Invites for you">
          <SectionHeader title="Invites for you" description="Say yes to become study buddies." />
          <ul className="space-y-2">
            {data.incoming.map((l: BuddyLink) => (
              <Row key={l.linkId} name={l.name} online={l.online} sub="wants to study with you">
                <Button size="sm" loading={busy === `acc-${l.linkId}`} onClick={() => act(`acc-${l.linkId}`, () => call("POST", `/api/together/links/${l.linkId}`, { action: "accept" }), `You and ${l.name} are study buddies`)}>
                  <Check size={14} aria-hidden /> Accept
                </Button>
                <Button size="sm" variant="ghost" loading={busy === `dec-${l.linkId}`} onClick={() => act(`dec-${l.linkId}`, () => call("POST", `/api/together/links/${l.linkId}`, { action: "decline" }))}>
                  Not now
                </Button>
              </Row>
            ))}
          </ul>
        </section>
      )}

      {/* study buddies */}
      <section aria-label="Your study buddies">
        <SectionHeader title="Your study buddies" description={data.buddies.length ? `${onlineBuddies.length} online now` : undefined} />
        {data.buddies.length === 0 ? (
          <EmptyState icon={Users} title="No study buddies yet" description="Invite a classmate from the list below and you can start a shared focus timer together." />
        ) : (
          <>
            {!session && (
              <div className="mb-3 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Focus length">
                <span className="mr-1 flex items-center gap-1.5 text-small font-bold text-fg-2"><Clock size={15} aria-hidden /> Focus for</span>
                {FOCUS.map((m) => (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={minutes === m}
                    onClick={() => setMinutes(m)}
                    className={clsx("min-h-9 rounded-full px-3.5 text-small font-extrabold transition-all", minutes === m ? "bg-sun text-[#3b2a00] shadow-[0_3px_0_var(--sun-dark)]" : "bg-sunken text-fg-2 hover:bg-border")}
                  >
                    {m} min
                  </button>
                ))}
              </div>
            )}
            <ul className="space-y-2">
              {data.buddies.map((b) => (
                <Row key={b.linkId} name={b.name} online={b.online} sub={b.online ? "online now" : "offline"}>
                  {!session && (
                    <Button size="sm" loading={busy === `go-${b.linkId}`} onClick={() => act(`go-${b.linkId}`, () => call("POST", "/api/together/session", { linkId: b.linkId, focusMinutes: minutes }), `${minutes}-minute session started`)}>
                      Study together
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" aria-label={`Remove ${b.name} as a study buddy`} loading={busy === `rm-${b.linkId}`} onClick={() => act(`rm-${b.linkId}`, () => call("DELETE", `/api/together/links/${b.linkId}`))}>
                    <X size={14} aria-hidden />
                  </Button>
                </Row>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* invites you sent */}
      {data.outgoing.length > 0 && (
        <section aria-label="Invites you sent">
          <SectionHeader title="Waiting for a reply" />
          <ul className="space-y-2">
            {data.outgoing.map((l) => (
              <Row key={l.linkId} name={l.name} online={l.online} sub="invite sent">
                <Button size="sm" variant="ghost" loading={busy === `cx-${l.linkId}`} onClick={() => act(`cx-${l.linkId}`, () => call("DELETE", `/api/together/links/${l.linkId}`))}>Cancel</Button>
              </Row>
            ))}
          </ul>
        </section>
      )}

      {/* who is on the app */}
      <section aria-label="Who is on StudyNest">
        <SectionHeader title="On StudyNest right now" description="Classmates who are online and have chosen to be found. Only their name is shown." />
        {data.online.length === 0 ? (
          <Card variant="flat" padding="sm" className="text-small text-fg-2">Nobody else is online right now. You can still find a friend by name below.</Card>
        ) : (
          <ul className="space-y-2">
            {data.online.map((p) => (
              <Row key={p.handle} name={p.name} online>
                {inviteButton(p)}
              </Row>
            ))}
          </ul>
        )}

        <div className="mt-5">
          <label htmlFor="find-friend" className="mb-1.5 block text-small font-bold">Find a friend by name</label>
          <div className="relative">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-3" />
            <input
              id="find-friend"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value.trim().length < 2) setResults(null);
              }}
              maxLength={40}
              autoComplete="off"
              placeholder="Type at least two letters"
              className="min-h-11 w-full rounded-[var(--radius-control)] border border-border-strong bg-surface py-2 pl-10 pr-3 text-small outline-none transition-colors focus:border-accent"
            />
          </div>
          {query.trim().length >= 2 && results && (
            results.length === 0 ? (
              <p className="mt-3 text-small text-fg-3">No one found with that name. They may not be on StudyNest yet, or they&apos;ve chosen not to be listed.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {results.map((p) => (
                  <Row key={p.handle} name={p.name} online={p.online}>
                    {inviteButton(p)}
                  </Row>
                ))}
              </ul>
            )
          )}
        </div>
      </section>

      <p className="text-center text-caption text-fg-3">
        Only your name and whether you&apos;re online are shown to classmates. You can hide yourself any time in{" "}
        <Link href="/settings" className="font-bold text-accent underline">Settings</Link>.
      </p>
    </div>
  );
}
