import Link from "next/link";
import { Bell, FileText, Megaphone, Users } from "lucide-react";
import clsx from "clsx";
import { Card } from "../ui";

export interface Notice {
  id: string;
  kind: "nexus" | "notes" | "invite";
  title: string;
  body?: string;
  /** ISO time */
  at: string;
  unread: boolean;
  href?: string;
}

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${Math.max(1, mins)} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h ago`;
  const days = Math.round(mins / (60 * 24));
  return days === 1 ? "yesterday" : `${days} days ago`;
}

const ICON = { nexus: Megaphone, notes: FileText, invite: Users } as const;

function Row({ n }: { n: Notice }) {
  const Icon = ICON[n.kind];
  const inner = (
    <span className="flex items-start gap-3 px-4 py-3">
      <span className={clsx("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", n.kind === "nexus" ? "bg-accent-soft text-accent" : n.kind === "notes" ? "bg-leaf-soft text-leaf" : "bg-sun-soft text-sun-dark")}>
        <Icon size={15} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span className={clsx("min-w-0 flex-1 text-small leading-snug", n.unread ? "font-bold" : "font-medium")}>{n.title}</span>
          {n.unread && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blush" role="img" aria-label="new" />}
        </span>
        {n.body && <span className="mt-0.5 line-clamp-2 block text-caption text-fg-2">{n.body}</span>}
        <span className="mt-0.5 block text-caption text-fg-3">{ago(n.at)}</span>
      </span>
    </span>
  );
  return <li>{n.href ? <Link href={n.href} className="block transition-colors hover:bg-sunken/60">{inner}</Link> : inner}</li>;
}

/** What is new for this student: Nexus announcements, fresh class notes and study invites. */
export function Notifications({ items, unread, syncedAt, show = 4 }: { items: Notice[]; unread: number; syncedAt: string | null; show?: number }) {
  const top = items.slice(0, show);
  const rest = items.slice(show, 60);
  return (
    <section aria-labelledby="notif-h" id="notifications">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="notif-h" className="flex items-center gap-2 text-h1">
          <Bell size={20} aria-hidden /> Notifications
          {unread > 0 && <span className="rounded-full bg-blush px-2 py-0.5 text-caption font-bold text-white">{unread > 99 ? "99+" : unread} new</span>}
        </h2>
        {syncedAt && <span className="text-caption text-fg-3">Nexus checked {ago(syncedAt)}</span>}
      </div>
      {items.length === 0 ? (
        <Card variant="flat" padding="sm" className="!rounded-[var(--radius-tile)] text-small text-fg-2">
          Nothing new. Announcements from Nexus, new class notes and study invites will show up here.
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden !rounded-[var(--radius-tile)]">
          <ul className="divide-y divide-border">
            {top.map((n) => (
              <Row key={n.id} n={n} />
            ))}
          </ul>
          {rest.length > 0 && (
            <details className="group border-t border-border">
              <summary className="cursor-pointer list-none px-4 py-2.5 text-small font-semibold text-accent hover:bg-sunken/60 [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Show {rest.length} more</span>
                <span className="hidden group-open:inline">Show fewer</span>
              </summary>
              <ul className="divide-y divide-border border-t border-border">
                {rest.map((n) => (
                  <Row key={n.id} n={n} />
                ))}
              </ul>
            </details>
          )}
        </Card>
      )}
    </section>
  );
}
