"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, RotateCcw, X } from "lucide-react";
import clsx from "clsx";
import { Avatar } from "../Avatar";
import { Markdown } from "./Markdown";
import { IconButton } from "../ui";
import { LibraryScene } from "../scene/LibraryScene";

interface Msg {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: string[];
  error?: boolean;
}

const SUGGESTIONS = [
  "What should I do right now?",
  "What am I behind on?",
  "What's due soon?",
  "Which mentor should I talk to?",
  "Plan my free time this week",
  "How's my attendance?",
];

const storageKey = (slug: string) => `mighty_chat_${slug}`;

function load(slug: string): Msg[] {
  try {
    const raw = window.localStorage.getItem(storageKey(slug));
    return raw ? (JSON.parse(raw) as Msg[]).slice(-30) : [];
  } catch {
    return [];
  }
}

/**
 * The Study Copilot: a launcher on every page that opens a chat panel on the right.
 * History is kept per profile in this browser only.
 */
export function ChatDock({ slug, name, avatar, demo }: { slug: string; name: string; avatar: string | null; demo: boolean }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(() => (typeof window === "undefined" ? [] : load(slug)));
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [unread, setUnread] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey(slug), JSON.stringify(msgs.filter((m) => !m.error).slice(-30)));
    } catch {
      /* history just won't persist */
    }
  }, [msgs, slug]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, loading, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  async function ask(text: string, history: Msg[]) {
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.filter((m) => !m.error).slice(-14).map((m) => ({ role: m.role, content: m.content })) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setMsgs((p) => [...p, { id: crypto.randomUUID(), role: "assistant", content: data.reply, sources: data.sources }]);
      if (!openRef.current) setUnread(true);
    } catch (err) {
      setMsgs((p) => [...p, { id: crypto.randomUUID(), role: "assistant", error: true, content: err instanceof Error ? err.message : "Something went wrong." }]);
    } finally {
      setLoading(false);
    }
    void text;
  }

  function send(text: string) {
    const q = text.trim();
    if (!q || loading) return;
    const next: Msg[] = [...msgs.filter((m) => !m.error), { id: crypto.randomUUID(), role: "user", content: q }];
    setMsgs(next);
    setInput("");
    ask(q, next);
  }

  function retry() {
    const history = msgs.filter((m) => !m.error);
    if (history.length && history[history.length - 1].role === "user") {
      setMsgs(history);
      ask(history[history.length - 1].content, history);
    }
  }

  const empty = msgs.length === 0;

  return (
    <>
      {!open && (
        <button
          onClick={() => { setOpen(true); setUnread(false); }}
          aria-label="Open Study Copilot"
          className="animate-glow group fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] right-4 z-[45] flex items-center gap-2 rounded-full bg-[var(--rail)] p-1.5 pr-4 shadow-2 ring-1 ring-white/10 transition-transform duration-200 hover:scale-105 active:scale-95 md:bottom-6 md:right-6"
        >
          <span className="animate-bob relative block">
            <Image src="/logo.jpg" alt="" width={44} height={44} className="size-11 rounded-full ring-2 ring-[#ffe14d]" />
            {unread && <span className="absolute -right-0.5 -top-0.5 size-3.5 rounded-full bg-[var(--hero-to)] ring-2 ring-[var(--rail)]" aria-label="New reply" />}
          </span>
          <span className="text-small font-medium text-white">Ask Mighty</span>
        </button>
      )}

      {open && (
        <aside
          role="dialog"
          aria-label="Study Copilot"
          className="animate-sheet fixed inset-0 z-50 flex flex-col overflow-hidden border-border bg-surface shadow-2 md:inset-auto md:bottom-4 md:right-4 md:top-4 md:w-[26rem] md:rounded-[var(--radius-sheet)] md:border"
        >
          <header className="tile-ink scene-banner !rounded-none flex items-center gap-3 px-4 py-3" data-daypart="night">
            <LibraryScene kind="reading" className="scene-art opacity-60" />
            <span className="animate-bob block">
              <Image src="/logo.jpg" alt="" width={40} height={40} className="size-10 rounded-full ring-2 ring-[#ffe14d]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-h3 leading-tight">Study Copilot</p>
              <p className="truncate text-caption text-white/60">{demo ? "Demo data · sample student" : "Knows your Nexus data, calendar and priorities"}</p>
            </div>
            {!empty && <IconButton label="Clear chat" icon={RotateCcw} className="!text-white/70 hover:!bg-white/10 hover:!text-white" onClick={() => setMsgs([])} />}
            <IconButton label="Close chat" icon={X} className="!text-white/70 hover:!bg-white/10 hover:!text-white" onClick={() => setOpen(false)} />
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite" aria-busy={loading}>
            {empty && (
              <div className="animate-enter">
                <div className="flex items-start gap-2.5">
                  <Image src="/logo.jpg" alt="" width={28} height={28} className="mt-0.5 size-7 shrink-0 rounded-full ring-1 ring-[#ffe14d]" />
                  <div className="rounded-2xl rounded-tl-sm bg-sunken px-3.5 py-2.5 text-small">
                    Hi {name}! Ask me about your marks, attendance, schedule, free time, deadlines, mentors, or what to do first. I read your real data, and I&apos;ll say so when something isn&apos;t available.
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 pl-[2.375rem]">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="min-h-9 rounded-full border border-border-strong px-3 text-small text-fg-2 transition-all duration-150 hover:-translate-y-px hover:border-accent hover:bg-accent-soft hover:text-fg">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {msgs.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="animate-pop flex items-end justify-end gap-2">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-accent px-3.5 py-2 text-small text-on-accent">{m.content}</div>
                  <Avatar slug={slug} name={name} avatar={avatar} size={26} />
                </div>
              ) : (
                <div key={m.id} className="animate-pop flex items-start gap-2.5">
                  <Image src="/logo.jpg" alt="" width={28} height={28} className="mt-0.5 size-7 shrink-0 rounded-full ring-1 ring-[#ffe14d]" />
                  <div className="min-w-0 max-w-[88%]">
                    <div className={clsx("rounded-2xl rounded-tl-sm px-3.5 py-2.5", m.error ? "border border-danger/30 bg-danger/5 text-small text-fg" : "bg-sunken")}>
                      {m.error ? <p>{m.content}</p> : <Markdown text={m.content} />}
                    </div>
                    {m.error && <button onClick={retry} className="mt-1.5 text-caption font-medium text-accent hover:underline">Try again</button>}
                    {m.sources && m.sources.length > 0 && <p className="mt-1 px-1 text-caption text-fg-3">Checked: {m.sources.join(", ")}</p>}
                  </div>
                </div>
              )
            )}

            {loading && (
              <div className="animate-pop flex items-center gap-2.5" role="status" aria-label="Mighty is thinking">
                <Image src="/logo.jpg" alt="" width={28} height={28} className="size-7 shrink-0 rounded-full ring-1 ring-[#ffe14d]" />
                <div className="flex gap-1.5 rounded-2xl rounded-tl-sm bg-sunken px-4 py-3">
                  {[0, 1, 2].map((i) => <span key={i} className="animate-bob size-2 rounded-full bg-fg-3" style={{ animationDelay: `${i * 0.18}s` }} />)}
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); send(input); }}
            className="border-t border-border bg-surface px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3"
          >
            <div className="flex items-end gap-2 rounded-[22px] border border-border-strong bg-bg p-1.5 transition-colors focus-within:border-accent">
              <label htmlFor="chat-input" className="sr-only">Ask the Study Copilot</label>
              <textarea
                id="chat-input"
                ref={inputRef}
                value={input}
                rows={Math.min(4, Math.max(1, input.split("\n").length))}
                maxLength={1000}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
                placeholder="Ask about your marks, calendar, mentors, priorities…"
                className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-3 py-2 text-small outline-none placeholder:text-fg-3"
              />
              <button type="submit" disabled={!input.trim() || loading} aria-label="Send message" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent transition-all duration-150 hover:scale-105 active:scale-90 disabled:scale-100 disabled:opacity-40">
                <ArrowUp size={18} aria-hidden />
              </button>
            </div>
            <p className="mt-1.5 px-2 text-center text-caption text-fg-3">Read-only. Your data is sent to Google Gemini to answer.</p>
          </form>
        </aside>
      )}
    </>
  );
}
