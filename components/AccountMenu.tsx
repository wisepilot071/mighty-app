"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronsUpDown, LogOut, Settings } from "lucide-react";
import clsx from "clsx";
import { useToast } from "./Toast";
import { Avatar } from "./Avatar";

/** The signed-in student's name and photo, with Settings and Sign out. There is no way to switch to another profile. */
export function AccountMenu({
  name,
  slug,
  avatar,
  placement = "down",
  compact = false,
  dark = false,
}: {
  name: string;
  slug: string;
  avatar?: string | null;
  placement?: "up" | "down";
  compact?: boolean;
  dark?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const ref = useRef<HTMLDivElement>(null);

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

  async function signOut() {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) throw new Error();
      // a shared computer should not keep this student’s chat history
      try {
        window.localStorage.removeItem(`mighty_chat_${slug}`);
      } catch {
        /* nothing stored */
      }
      router.push("/login");
      router.refresh();
    } catch {
      setBusy(false);
      toast.error("Couldn't sign out", "Check your connection and try again.");
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${name}`}
        className={clsx(
          "flex items-center gap-2.5 rounded-[var(--radius-control)] text-left transition-colors duration-150",
          dark ? "text-white hover:bg-white/10" : "hover:bg-sunken",
          compact ? "min-h-10 px-1.5 py-1" : "w-full px-2 py-2"
        )}
      >
        <Avatar slug={slug} name={name} avatar={avatar} size={compact ? 32 : 38} className="ring-2 ring-[#ffe14d]/70" />
        {!compact && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-small font-medium">{name}</span>
            <span className={clsx("block text-caption", dark ? "text-white/50" : "text-fg-3")}>Account</span>
          </span>
        )}
        {compact && <span className="max-w-28 truncate text-small font-medium">{name}</span>}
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
          <Link href="/settings" role="menuitem" onClick={() => setOpen(false)} className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-small text-fg transition-colors hover:bg-sunken">
            <Settings size={15} aria-hidden /> Settings
          </Link>
          <button role="menuitem" onClick={signOut} disabled={busy} className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-small text-fg transition-colors hover:bg-sunken disabled:opacity-60">
            <LogOut size={15} aria-hidden /> {busy ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}
