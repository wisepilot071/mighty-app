import Link from "next/link";
import { Bell } from "lucide-react";
import clsx from "clsx";

/** The bell that opens all notifications, with a count of new ones. */
export function NotificationBell({ unread, className }: { unread: number; className?: string }) {
  return (
    <Link
      href="/notifications"
      aria-label={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
      className={clsx("relative flex size-10 items-center justify-center rounded-full bg-surface text-fg shadow-1 ring-1 ring-border transition-transform hover:scale-105", className)}
    >
      <Bell size={18} aria-hidden />
      {unread > 0 && (
        <span aria-hidden className="absolute -right-1 -top-1 min-w-5 rounded-full bg-blush px-1 text-center text-[11px] font-bold leading-5 text-white ring-2 ring-bg">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
