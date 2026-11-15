"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Home,
  ListChecks,
  BookOpen,
  Brain,
  Users,
  NotebookText,
  TrendingUp,
  CalendarDays,
  ClipboardList,
  Settings,
  Bell,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import clsx from "clsx";
import { Brand } from "./Brand";

interface Item {
  href: string;
  label: string;
  icon: LucideIcon;
}

const PRIMARY: Item[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/plan", label: "Plan", icon: ListChecks },
  { href: "/insights", label: "Growth", icon: TrendingUp },
  { href: "/subjects", label: "Subjects", icon: BookOpen },
  { href: "/notes", label: "Notes", icon: NotebookText },
  { href: "/memory", label: "Memory", icon: Brain },
  { href: "/together", label: "Study together", icon: Users },
];
const MANAGE: Item[] = [
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/tasks", label: "Tasks", icon: ClipboardList },
  { href: "/settings", label: "Settings", icon: Settings },
];

// Four everyday destinations live in the bottom bar; everything else sits one tap away in "More".
const MOBILE_TABS = PRIMARY.filter((i) => ["/", "/plan", "/insights", "/memory"].includes(i.href));
const MOBILE_MORE: Item[] = [...PRIMARY.filter((i) => ["/subjects", "/notes", "/together"].includes(i.href)), ...MANAGE];

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

function SideLink({ item, pathname, badge = 0 }: { item: Item; pathname: string; badge?: number }) {
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={clsx(
        "group relative flex items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 text-small font-medium transition-colors duration-150",
        item.href === "/notes" ? "magic-gold font-bold" : active ? "book-texture-soft bg-[var(--rail-pill)] text-[var(--rail-fg-active)]" : "text-[var(--rail-fg)] hover:bg-white/5 hover:text-white"
      )}
    >
      <span
        aria-hidden
        className={clsx("absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-accent transition-all duration-300", active ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0")}
      />
      <Icon size={18} className={clsx("transition-transform duration-200 group-hover:scale-110", active ? "text-accent" : "")} aria-hidden />
      {item.label}
      {badge > 0 && <span className="ml-auto rounded-full bg-[#ffb800] px-2 py-0.5 text-caption font-extrabold text-[#3b2a00]" aria-label={`${badge} waiting`}>{badge}</span>}
    </Link>
  );
}

export function Nav({ account, pendingInvites = 0, unreadNotices = 0 }: { account: React.ReactNode; pendingInvites?: number; unreadNotices?: number }) {
  const pathname = usePathname();
  // The sheet belongs to the page it was opened on, so navigating closes it without an effect.
  const [moreFor, setMoreFor] = useState<string | null>(null);
  const moreOpen = moreFor === pathname;
  const setMoreOpen = (open: boolean) => setMoreFor(open ? pathname : null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const moreActive = MOBILE_MORE.some((i) => isActive(pathname, i.href));

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMoreFor(null);
    document.addEventListener("keydown", onKey);
    sheetRef.current?.querySelector<HTMLElement>("a")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [moreOpen]);

  return (
    <>
      {/* Desktop sidebar */}
      <nav aria-label="Main" className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col bg-[var(--rail)] px-3 py-5 md:flex">
        <Link href="/" className="mb-7 rounded-lg px-2" aria-label="StudyNest home">
          <Brand size={34} tone="light" />
        </Link>
        <div className="flex flex-col gap-0.5">
          {PRIMARY.map((i) => <SideLink key={i.href} item={i} pathname={pathname} badge={i.href === "/together" ? pendingInvites : i.href === "/notifications" ? unreadNotices : 0} />)}
        </div>
        <p className="mb-1.5 mt-7 px-3 text-caption font-medium text-white/40">Manage</p>
        <div className="flex flex-col gap-0.5">
          {MANAGE.map((i) => <SideLink key={i.href} item={i} pathname={pathname} />)}
        </div>
        <div className="mt-auto border-t border-white/10 pt-4">{account}</div>
      </nav>

      {/* Mobile bottom bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 rounded-[28px] bg-[var(--rail)] p-1.5 shadow-2 md:hidden"
      >
        <ul className="grid grid-cols-5 gap-1">
          {MOBILE_TABS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-[22px] text-caption font-medium transition-all duration-300",
                    active ? "bg-[var(--rail-pill)] text-white" : "text-[var(--rail-fg)] active:scale-95"
                  )}
                >
                  <Icon size={20} strokeWidth={active ? 2.2 : 1.7} className={clsx("transition-transform duration-300", active && "-translate-y-px scale-110 text-accent")} aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              className={clsx(
                "relative flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-[22px] text-caption font-medium transition-all duration-300",
                moreActive ? "bg-[var(--rail-pill)] text-white" : "text-[var(--rail-fg)] active:scale-95"
              )}
            >
              <span className="relative">
                <Menu size={20} className={moreActive ? "text-accent" : undefined} aria-hidden />
                {pendingInvites > 0 && <span aria-hidden className="absolute -right-1.5 -top-1 size-2.5 rounded-full bg-[#ffb800] ring-2 ring-[var(--rail)]" />}
                <span aria-hidden className="animate-twinkle absolute -left-2 -top-1.5 text-[10px] text-[#ffd447] [text-shadow:0_0_6px_#ffb800]">✦</span>
              </span>
              More
            </button>
          </li>
        </ul>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="presentation">
          <button aria-label="Close menu" onClick={() => setMoreOpen(false)} className="absolute inset-0 bg-black/40" />
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="More"
            className="animate-sheet absolute inset-x-0 bottom-0 rounded-t-[var(--radius-sheet)] border-t border-border bg-elevated px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3"
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border-strong" aria-hidden />
            <div className="mb-2 flex items-center justify-between">
              <p className="text-h3">More</p>
              <button onClick={() => setMoreOpen(false)} aria-label="Close menu" className="-mr-2 flex size-10 items-center justify-center rounded-lg text-fg-3 hover:bg-sunken">
                <X size={18} />
              </button>
            </div>
            <ul className="grid grid-cols-1 gap-1">
              {MOBILE_MORE.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={clsx(
                        "flex min-h-12 items-center gap-3 rounded-[var(--radius-control)] px-3 text-body font-medium transition-colors",
                        href === "/notes" ? "magic-gold font-bold" : active ? "bg-sunken text-fg" : "text-fg-2 active:bg-sunken"
                      )}
                    >
                      <Icon size={18} className={active ? "text-accent" : "text-fg-3"} aria-hidden />
                      {label}
                      {href === "/together" && pendingInvites > 0 && <span className="ml-auto rounded-full bg-sun px-2 py-0.5 text-caption font-extrabold text-[#3b2a00]">{pendingInvites}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
