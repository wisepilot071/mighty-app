"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowUpRight, Hand, Users } from "lucide-react";
import { Avatar } from "../Avatar";
import { celebrate } from "./fx";
import { useToast } from "../Toast";
import { formatMinutes } from "@/lib/time";

interface Person {
  slug: string;
  name: string;
  avatar: string | null;
}

export function BuddyCard({
  me,
  buddy,
}: {
  me: Person;
  buddy: (Person & { tasksTotal: number; tasksCompleted: number; studyMinutes: number }) | null;
}) {
  const toast = useToast();
  const fiveRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function send(type: "NICE_WORK" | "STUDY_TOGETHER") {
    setBusy(type);
    try {
      const res = await fetch("/api/duo/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type }) });
      if (!res.ok) throw new Error();
      if (type === "NICE_WORK") {
        celebrate(fiveRef.current, { count: 22, emoji: ["✋", "⭐", "✨"] });
        toast.success("High five sent ✋", `${buddy?.name} will see it in Duo.`);
      } else {
        toast.success("Invite sent", `Asked ${buddy?.name} to study together.`);
      }
    } catch {
      toast.error("Couldn't send that", "Try again in a moment.");
    } finally {
      setBusy(null);
    }
  }

  if (!buddy) {
    return (
      <div className="tile tile-pink p-5">
        <Users size={20} aria-hidden />
        <p className="mt-2 text-h3">No study buddy yet</p>
        <p className="text-small text-[var(--tile-fg-2)]">Create the second profile to see each other&apos;s progress.</p>
      </div>
    );
  }

  const status = buddy.tasksTotal > 0 ? `${buddy.tasksCompleted}/${buddy.tasksTotal} done today` : "hasn't planned today yet";

  return (
    <div className="tile tile-pink relative overflow-hidden p-5">
      <Link href="/duo" aria-label="Open Duo" className="arrow-btn absolute right-4 top-4 flex size-9 items-center justify-center rounded-full bg-white/85 text-[#1a2230]">
        <ArrowUpRight size={16} aria-hidden />
      </Link>
      <div className="flex items-center">
        <Avatar slug={me.slug} name={me.name} avatar={me.avatar} size={52} className="ring-[3px] ring-white" />
        <Avatar slug={buddy.slug} name={buddy.name} avatar={buddy.avatar} size={52} className="-ml-3 ring-[3px] ring-white" />
        <span className="animate-flicker ml-2 text-xl" aria-hidden>💞</span>
      </div>
      <p className="mt-3 text-h3">{buddy.name} {status}</p>
      <p className="text-small text-[var(--tile-fg-2)]">{buddy.studyMinutes > 0 ? `${formatMinutes(buddy.studyMinutes)} studied` : "Cheer them on, it counts."}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          ref={fiveRef}
          onClick={() => send("NICE_WORK")}
          disabled={busy !== null}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#1a2230] px-4 text-small font-medium text-white transition-transform duration-150 hover:scale-105 active:scale-95 disabled:opacity-60"
        >
          <Hand size={15} aria-hidden /> High five
        </button>
        <button
          onClick={() => send("STUDY_TOGETHER")}
          disabled={busy !== null}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/75 px-4 text-small font-medium text-[#1a2230] transition-transform duration-150 hover:scale-105 active:scale-95 disabled:opacity-60"
        >
          Study together?
        </button>
      </div>
    </div>
  );
}
