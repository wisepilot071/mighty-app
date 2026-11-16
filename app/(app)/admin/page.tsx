import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { desc } from "drizzle-orm";
import { Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { isOwner } from "@/lib/owner";
import { formatISTShort } from "@/lib/time";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Sign-ups", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const DAY = 86400e3;
const ONLINE_MS = 150_000;

/** Every student and the time it was read, worked out outside the page so the page itself stays pure. */
async function loadSignups() {
  const rows = await db
    .select({
      name: schema.users.name,
      email: schema.users.nexusEmail,
      enrollmentNo: schema.users.nexusEnrollmentNo,
      program: schema.users.program,
      batch: schema.users.batch,
      createdAt: schema.users.createdAt,
      lastSyncAt: schema.users.lastSyncAt,
      lastSeenAt: schema.users.lastSeenAt,
      onboardingComplete: schema.users.onboardingComplete,
    })
    .from(schema.users)
    .orderBy(desc(schema.users.createdAt));

  return { rows, now: Date.now() };
}

/**
 * Owner-only: who has signed up. Anyone who is not the owner gets a plain "not found", so the page does not
 * even admit it exists. Only names, contact and activity are shown: never tokens, passwords or anyone's planner.
 */
export default async function AdminPage() {
  const user = await requireUser();
  if (!isOwner(user)) notFound();

  const { rows, now } = await loadSignups();
  const lastWeek = rows.filter((r) => now - Date.parse(r.createdAt) < 7 * DAY).length;
  const today = rows.filter((r) => now - Date.parse(r.createdAt) < DAY).length;
  const activeWeek = rows.filter((r) => r.lastSeenAt && now - Date.parse(r.lastSeenAt) < 7 * DAY).length;
  const onlineNow = rows.filter((r) => r.lastSeenAt && now - Date.parse(r.lastSeenAt) < ONLINE_MS).length;

  const stats = [
    { label: "Students signed up", value: rows.length },
    { label: "Joined in the last 24 hours", value: today },
    { label: "Joined in the last 7 days", value: lastWeek },
    { label: "Active in the last 7 days", value: activeWeek },
    { label: "Online now", value: onlineNow },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Sign-ups" emoji="📈" description="Only you can see this page. Everyone else gets “page not found”." />

      <ul className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {stats.map((s) => (
          <li key={s.label}>
            <Card padding="md" className="lift-soft h-full !rounded-[var(--radius-tile)]">
              <p className="text-display tabular-nums text-accent">{s.value}</p>
              <p className="mt-1 text-caption font-semibold text-fg-2">{s.label}</p>
            </Card>
          </li>
        ))}
      </ul>

      <section>
        <h2 className="section-title mb-3 flex items-center gap-2 text-h3"><Users size={17} aria-hidden /> Every student, newest first</h2>
        <Card padding="none" className="overflow-x-auto !rounded-[var(--radius-tile)]">
          <table className="w-full min-w-[720px] text-left text-small">
            <thead className="bg-sunken text-caption font-semibold text-fg-2">
              <tr>
                <th className="px-4 py-2.5">#</th>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Mesa email</th>
                <th className="px-4 py-2.5">Enrolment no.</th>
                <th className="px-4 py-2.5">Batch</th>
                <th className="px-4 py-2.5">Signed up</th>
                <th className="px-4 py-2.5">Last active</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r, i) => {
                const online = r.lastSeenAt && now - Date.parse(r.lastSeenAt) < ONLINE_MS;
                return (
                  <tr key={r.enrollmentNo} className="transition-colors hover:bg-sunken/60">
                    <td className="px-4 py-2.5 tabular-nums text-fg-3">{rows.length - i}</td>
                    <td className="px-4 py-2.5 font-semibold">
                      <span className="flex items-center gap-2">
                        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-caption font-bold text-accent">{r.name.charAt(0)}</span>
                        {r.name}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-fg-2">{r.email ?? "—"}</td>
                    <td className="px-4 py-2.5 tabular-nums text-fg-2">{r.enrollmentNo}</td>
                    <td className="px-4 py-2.5 text-fg-2">{r.batch ?? "—"}</td>
                    <td className="px-4 py-2.5 text-fg-2">{formatISTShort(r.createdAt)}</td>
                    <td className="px-4 py-2.5 text-fg-2">{r.lastSeenAt ? formatISTShort(r.lastSeenAt) : "—"}</td>
                    <td className="px-4 py-2.5">
                      {online ? (
                        <span className="rounded-full bg-[color-mix(in_srgb,var(--success)_15%,transparent)] px-2 py-0.5 text-caption font-bold text-[var(--success)]">Online</span>
                      ) : r.onboardingComplete ? (
                        <span className="rounded-full bg-sunken px-2 py-0.5 text-caption font-semibold text-fg-2">Set up</span>
                      ) : (
                        <span className="rounded-full bg-[color-mix(in_srgb,var(--warning)_15%,transparent)] px-2 py-0.5 text-caption font-semibold text-[var(--warning)]">Setup not finished</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
        <p className="mt-2 text-caption text-fg-3">Times are India time. Passwords, Nexus tokens and students&apos; plans are never shown here.</p>
      </section>
    </div>
  );
}
