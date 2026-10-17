"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ChevronsUpDown, Check } from "lucide-react";
import clsx from "clsx";
import { useToast } from "./Toast";
import { Avatar } from "./Avatar";

export function UserSwitcher({
  users,
  currentSlug,
  placement = "down",
  compact = false,
  dark = false,
}: {
  users: { slug: string; name: string; avatar?: string | null }[];
  currentSlug: string;
  placement?: "up" | "down";
  compact?: boolean;
  dark?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const ref = useRef<HTMLDivElement>(null);
  const current = users.find((u) => u.slug === currentSlug);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function switchTo(slug: string, name: string) {
    setOpen(false);
    if (slug === currentSlug) return;
    const res = await fetch("/api/user/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
    });
    if (!res.ok) return toast.error("Couldn't switch profile", "Check your connection and try again.");
    toast.success(`Switched to ${name}`);
    startTransition(() => router.refresh());
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        disabled={pending}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Profile: ${current?.name ?? "none"}. Switch profile`}
        className={clsx(
          "flex items-center gap-2.5 rounded-[var(--radius-control)] text-left transition-colors duration-150 disabled:opacity-60",
          dark ? "text-white hover:bg-white/10" : "hover:bg-sunken",
          compact ? "min-h-10 px-1.5 py-1" : "w-full px-2 py-2"
        )}
      >
        {current && <Avatar slug={current.slug} name={current.name} avatar={current.avatar} size={compact ? 32 : 38} className="ring-2 ring-[#ffe14d]/70" />}
        {!compact && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-small font-medium">{current?.name}</span>
            <span className={clsx("block text-caption", dark ? "text-white/50" : "text-fg-3")}>Switch profile</span>
          </span>
        )}
        {compact && <span className="text-small font-medium">{current?.name}</span>}
        <ChevronsUpDown size={14} className={clsx("shrink-0", dark ? "text-white/50" : "text-fg-3")} aria-hidden />
      </button>
      {open && (
        <div
          role="menu"
          className={clsx(
            "animate-pop absolute z-50 min-w-48 overflow-hidden rounded-[var(--radius-card)] border border-border-strong bg-elevated p-1 shadow-2",
            placement === "up" ? "bottom-full left-0 mb-2 w-full" : "right-0 top-full mt-2"
          )}
        >
          {users.map((u) => (
            <button
              key={u.slug}
              role="menuitemradio"
              aria-checked={u.slug === currentSlug}
              onClick={() => switchTo(u.slug, u.name)}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-small text-fg transition-colors hover:bg-sunken"
            >
              <Avatar slug={u.slug} name={u.name} avatar={u.avatar} size={26} />
              <span className="flex-1 text-left">{u.name}</span>
              {u.slug === currentSlug && <Check size={14} className="text-accent" aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
