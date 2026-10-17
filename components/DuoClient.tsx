"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import clsx from "clsx";
import { EmptyState, PageHeader, ProgressBar, SectionHeader } from "./ui";
import { Avatar } from "./Avatar";
import { Mascot } from "./dash/Mascot";
import { CountUp, celebrate } from "./dash/fx";
import { useToast } from "./Toast";
import { formatMinutes, formatTimeOfDay } from "@/lib/time";

interface Snapshot {
  slug: string;
  name: string;
  avatar: string | null;
  tasksTotal: number;
  tasksCompleted: number;
  studyMinutes: number;
  weeklyCompletionRate: number;
}

interface DuoMessage {
  id: string;
  fromUserId: string;
  type: string;
  message: string | null;
  createdAt: string;
}

const SIGNALS = [
  { type: "DONE", emoji: "✅", label: "Done for today", short: "is done for today", tile: "tile-mint", burst: ["✅", "⭐", "✨"] },
  { type: "NEED_HELP", emoji: "🆘", label: "Need help", short: "needs help", tile: "tile-pink", burst: ["🆘", "💬"] },
  { type: "STUDY_TOGETHER", emoji: "📚", label: "Study together?", short: "asked to study together", tile: "tile-yellow", burst: ["📚", "✏️", "💡"] },
  { type: "NICE_WORK", emoji: "✋", label: "High five", short: "sent a high five", tile: "tile-lilac", burst: ["✋", "🎉", "⭐"] },
];

function PersonTile({ snap, self, tone }: { snap: Snapshot; self?: boolean; tone: string }) {
  return (
    <div className={clsx("tile animate-tile p-5", tone)}>
      <div className="flex items-center gap-3">
        <Avatar slug={snap.slug} name={snap.name} avatar={snap.avatar} size={56} className="ring-4 ring-white/80" />
        <div>
          <p className="text-h2">{snap.name}{self && <span className="ml-1.5 text-caption font-normal text-[var(--tile-fg-2)]">you</span>}</p>
          <p className="text-caption text-[var(--tile-fg-2)]">{snap.tasksTotal > 0 ? `${formatMinutes(snap.studyMinutes)} studied today` : "nothing planned today"}</p>
        </div>
      </div>
      <p className="mt-4 text-display tabular" style={{ fontFamily: "var(--font-display)" }}>
        {snap.tasksTotal > 0 ? <><CountUp value={snap.tasksCompleted} />/{snap.tasksTotal}</> : "·"}
      </p>
      <p className="text-caption text-[var(--tile-fg-2)]">tasks done today</p>
      <div className="mt-3"><ProgressBar value={snap.weeklyCompletionRate} color="#1a2230" className="!bg-black/10" label={`${snap.name}'s weekly completion`} /></div>
      <p className="mt-1.5 text-caption text-[var(--tile-fg-2)]">{snap.weeklyCompletionRate}% of this week&apos;s plan</p>
    </div>
  );
}

export function DuoClient({ me, them, messages: initialMessages, myUserId }: { me: Snapshot; them: Snapshot | null; messages: DuoMessage[]; myUserId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [, startTransition] = useTransition();
  const [messages, setMessages] = useState(initialMessages);
  const [prevInitialMessages, setPrevInitialMessages] = useState(initialMessages);
  const [sending, setSending] = useState<string | null>(null);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  if (initialMessages !== prevInitialMessages) {
    setPrevInitialMessages(initialMessages);
    setMessages(initialMessages);
  }

  async function send(type: string) {
    setSending(type);
    try {
      const res = await fetch("/api/duo/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type }) });
      if (!res.ok) throw new Error();
      const data = await res.json();
      celebrate(refs.current[type], { count: 20, emoji: SIGNALS.find((s) => s.type === type)?.burst });
      toast.success("Sent", them ? `${them.name} will see this.` : undefined);
      startTransition(() => {
        setMessages((prev) => [data.message, ...prev]);
        router.refresh();
      });
    } catch {
      toast.error("Couldn't send that", "Try again in a moment.");
    } finally {
      setSending(null);
    }
  }

  const bothOnTrack = them && me.weeklyCompletionRate >= 60 && them.weeklyCompletionRate >= 60;
  const status = !them
    ? "Create the second profile to unlock Duo."
    : bothOnTrack
      ? "You're both on track this week. Keep it rolling!"
      : me.tasksTotal === 0 && them.tasksTotal === 0
        ? "Neither of you has a plan today yet. Perfect time to start together."
        : "A quick check-in could help today. Send a signal below.";

  return (
    <div className="space-y-8">
      <PageHeader title="Duo" emoji="💞" description="Stay aware of each other. Not a competition." />
      <Mascot lines={[status, "Teams that study together stay consistent. Send a high five!", "Tip: ask your partner to explain a topic. Teaching is the best test."]} />

      {them && (
        <div className="tile tile-hero animate-tile relative flex items-center justify-center gap-4 overflow-hidden p-6 sm:gap-6">
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/10 [animation:shimmer-sweep_5s_ease-in-out_infinite]" />
          <Avatar slug={me.slug} name={me.name} avatar={me.avatar} size={76} className="animate-float ring-4 ring-white/90" />
          <span className="flex items-center gap-1 text-white/80" aria-hidden>
            <span className="h-0.5 w-6 rounded-full bg-white/50 sm:w-12" /><span className="animate-flicker text-2xl">💞</span><span className="h-0.5 w-6 rounded-full bg-white/50 sm:w-12" />
          </span>
          <Avatar slug={them.slug} name={them.name} avatar={them.avatar} size={76} className="animate-float ring-4 ring-white/90 [animation-delay:-2.5s]" />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <PersonTile snap={me} self tone="tile-mint" />
        {them ? <PersonTile snap={them} tone="tile-pink" /> : <EmptyState icon={Users} title="No partner yet" description="Create the second profile to see each other's progress." />}
      </div>

      {them && (
        <section>
          <SectionHeader title="Send a signal" description={`${them.name} sees these in their Duo feed.`} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SIGNALS.map((s, i) => (
              <button
                key={s.type}
                ref={(el) => { refs.current[s.type] = el; }}
                onClick={() => send(s.type)}
                disabled={sending !== null}
                className={clsx("tile tile-lift animate-tile flex min-h-28 flex-col items-center justify-center gap-2 p-3 text-center text-small font-medium disabled:opacity-60", s.tile)}
                style={{ ["--d" as string]: `${i * 80}ms` }}
              >
                <span className={clsx("text-3xl", sending === s.type && "animate-hop")} aria-hidden>{s.emoji}</span>
                {s.label}
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionHeader title="Activity" />
        {messages.length === 0 ? (
          <EmptyState icon={Users} title="Nothing yet" description="Signals you and your partner send will show up here." />
        ) : (
          <ul className="space-y-2">
            {messages.map((m) => {
              const sig = SIGNALS.find((a) => a.type === m.type);
              const mine = m.fromUserId === myUserId;
              const who = mine ? me : them;
              return (
                <li key={m.id} className="animate-enter flex items-center gap-3 rounded-full border border-border bg-surface py-2 pl-2 pr-4 shadow-1">
                  {who && <Avatar slug={who.slug} name={who.name} avatar={who.avatar} size={34} />}
                  <span className="flex-1 text-small"><span className="font-medium">{mine ? "You" : them?.name}</span> {sig?.short ?? m.type.toLowerCase()} <span aria-hidden>{sig?.emoji}</span></span>
                  <span className="text-meta text-fg-3">{formatTimeOfDay(m.createdAt)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
