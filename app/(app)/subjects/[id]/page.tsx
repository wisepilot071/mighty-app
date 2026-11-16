import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ListTree } from "lucide-react";
import { and, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { findOwnedSubject } from "@/lib/access";
import { getTopics, getSubjectProgress } from "@/lib/data";
import { db, schema } from "@/lib/db";
import clsx from "clsx";
import { Badge, EmptyState, SectionHeader } from "@/components/ui";
import { CountUp } from "@/components/dash/fx";
import { SubjectIcon } from "@/components/SubjectIcon";
import { TopicRow } from "@/components/TopicRow";
import { AddTopicForm } from "@/components/AddTopicForm";
import { todayISO, formatMinutes } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function SubjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  // someone else's subject is "not found", exactly like one that doesn't exist
  const subject = await findOwnedSubject(user.id, id);
  if (!subject) notFound();

  const topics = await getTopics(user.id, id);
  const progress = await getSubjectProgress(user.id, id);
  const currentTopic = topics.find((t) => t.status === "IN_PROGRESS");
  const strong = topics.filter((t) => (t.confidence ?? 0) >= 4);
  const weak = topics.filter((t) => t.confidence != null && t.confidence <= 2);

  const pending = await db
    .select()
    .from(schema.revisionItems)
    .where(and(eq(schema.revisionItems.userId, user.id), eq(schema.revisionItems.status, "PENDING")));
  const topicIds = new Set(topics.map((t) => t.id));
  const dueForSubject = pending.filter((r) => topicIds.has(r.topicId) && r.reviewDate <= todayISO());

  const remainingTasks = await db.select().from(schema.tasks).where(and(eq(schema.tasks.userId, user.id), eq(schema.tasks.subjectId, id), eq(schema.tasks.status, "NOT_STARTED")));
  const remainingMinutes = remainingTasks.reduce((s, t) => s + t.estimatedMinutes, 0);
  const requirements: string[] = subject.recurringRequirements ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <Link href="/subjects" className="-ml-2 mb-3 inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-small text-fg-2 transition-colors hover:bg-sunken hover:text-fg">
          <ChevronLeft size={15} aria-hidden /> Subjects
        </Link>
        <div className="tile tile-peach animate-tile relative overflow-hidden p-6">
          <span aria-hidden className="animate-float pointer-events-none absolute -right-6 -top-6 size-32 rounded-full opacity-40 blur-2xl" style={{ backgroundColor: subject.color }} />
          <div className="flex items-center gap-4">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-white/85 text-[#1a2230]">
              <SubjectIcon icon={subject.icon} size={26} aria-hidden />
            </span>
            <div className="min-w-0">
              <h1 className="text-h1">{subject.name}</h1>
              <p className="text-small text-[var(--tile-fg-2)]">{progress.total === 0 ? "No topics yet" : `${progress.completed} of ${progress.total} topics done`}</p>
            </div>
          </div>
          <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-black/10" role="progressbar" aria-valuenow={progress.progressPct} aria-valuemin={0} aria-valuemax={100} aria-label={`${subject.name} progress`}>
            <div className="h-full rounded-full bg-[#1a2230] transition-[width] duration-1000" style={{ width: `${Math.max(3, progress.progressPct)}%` }} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        {[
          { cls: "tile-mint", label: "Revision due", value: <CountUp value={dueForSubject.length} /> },
          { cls: "tile-yellow", label: "Work left", value: formatMinutes(remainingMinutes) },
          { cls: "tile-lilac", label: "Studying now", value: <span className="block truncate text-h3">{currentTopic?.name ?? "—"}</span> },
        ].map((m, i) => (
          <div key={m.label} className={clsx("tile animate-tile p-4", m.cls)} style={{ ["--d" as string]: `${i * 90}ms` }}>
            <p className="text-caption text-[var(--tile-fg-2)]">{m.label}</p>
            <p className="mt-2 text-h1 tabular" style={{ fontFamily: "var(--font-display)" }}>{m.value}</p>
          </div>
        ))}
      </div>

      {(subject.description || requirements.length > 0) && (
        <section>
          <SectionHeader title="What this subject needs" />
          {subject.description && <p className="max-w-prose text-small text-fg-2">{subject.description}</p>}
          {requirements.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{requirements.map((r) => <Badge key={r}>{r}</Badge>)}</div>}
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="tile tile-mint p-5">
          <p className="text-small font-semibold">Strong ({strong.length})</p>
          {strong.length === 0 ? <p className="mt-1.5 text-caption text-[var(--tile-fg-2)]">Rate topics 4 or 5 to see them here.</p> : <ul className="mt-2 space-y-1 text-small">{strong.map((t) => <li key={t.id} className="truncate">{t.name}</li>)}</ul>}
        </div>
        <div className="tile tile-pink p-5">
          <p className="text-small font-semibold">Needs improvement ({weak.length})</p>
          {weak.length === 0 ? <p className="mt-1.5 text-caption text-[var(--tile-fg-2)]">Topics rated 1 or 2 show up here.</p> : <ul className="mt-2 space-y-1 text-small">{weak.map((t) => <li key={t.id} className="truncate">{t.name}</li>)}</ul>}
        </div>
      </div>

      <section>
        <SectionHeader title="Topics" description="Open a topic to rate how well you know it. That schedules your next review." />
        {topics.length === 0 ? (
          <EmptyState icon={ListTree} title="No topics yet" description="Add the chapters or concepts you need to learn. You can rate them as you go." />
        ) : (
          <div className="space-y-2">
            {topics.map((t) => (
              <TopicRow key={t.id} topic={{ id: t.id, name: t.name, status: t.status, confidence: t.confidence, nextReview: t.nextReview, lastStudied: t.lastStudied }} />
            ))}
          </div>
        )}
        <div className="mt-4"><AddTopicForm subjectId={id} /></div>
      </section>
    </div>
  );
}
