import Link from "next/link";
import clsx from "clsx";
import { NotebookPen, Repeat2 } from "lucide-react";
import { eq, and, desc } from "drizzle-orm";
import { getCurrentUser } from "@/lib/current-user";
import { getSubjects, getSubjectProgress, getTopics } from "@/lib/data";
import { db, schema } from "@/lib/db";
import { ArrowButton, EmptyState, PageHeader, SectionHeader, tileTone } from "@/components/ui";
import { SubjectIcon } from "@/components/SubjectIcon";
import { Mascot } from "@/components/dash/Mascot";
import { CountUp } from "@/components/dash/fx";
import { formatRelativeDate, todayISO } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function MemoryPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const subjects = await getSubjects(user.id);
  const today = todayISO();

  const recentLogs = await db
    .select({ log: schema.learningLogs, topicName: schema.topics.name, subjectName: schema.subjects.name })
    .from(schema.learningLogs)
    .leftJoin(schema.topics, eq(schema.learningLogs.topicId, schema.topics.id))
    .leftJoin(schema.subjects, eq(schema.topics.subjectId, schema.subjects.id))
    .where(eq(schema.learningLogs.userId, user.id))
    .orderBy(desc(schema.learningLogs.createdAt))
    .limit(10);

  const pending = await db
    .select()
    .from(schema.revisionItems)
    .where(and(eq(schema.revisionItems.userId, user.id), eq(schema.revisionItems.status, "PENDING")));

  const bySubject = await Promise.all(
    subjects.map(async (s) => {
      const [progress, topics] = await Promise.all([getSubjectProgress(s.id), getTopics(s.id)]);
      const ids = new Set(topics.map((t) => t.id));
      const dueCount = pending.filter((r) => ids.has(r.topicId) && r.reviewDate <= today).length;
      const lastStudied = topics.reduce<string | null>((max, t) => (t.lastStudied && (!max || t.lastStudied > max) ? t.lastStudied : max), null);
      return { subject: s, progress, dueCount, lastStudied };
    })
  );

  const totalDue = bySubject.reduce((s, b) => s + b.dueCount, 0);
  const active = bySubject.filter((b) => b.progress.total > 0);
  const untouched = bySubject.filter((b) => b.progress.total === 0);

  const lines = [
    totalDue > 0 ? `${totalDue} topic${totalDue === 1 ? " is" : "s are"} fading from memory. A 60-second recall saves them!` : "Nothing is fading. Your memory is in great shape 🧠",
    "Completing a task isn't the same as knowing it. This page tracks the second one.",
    "Try explaining a topic out loud. If you stumble, that's the spot to review.",
  ];

  return (
    <div className="space-y-8">
      <PageHeader title="Memory" emoji="🧠" description="What you actually know, what's fading, and what's due for review." />
      <Mascot lines={lines} />

      <section className="grid gap-4 md:grid-cols-[1fr_1.4fr]">
        <div className="tile tile-hero animate-tile relative overflow-hidden p-6">
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/10 [animation:shimmer-sweep_5s_ease-in-out_1s_infinite]" />
          <p className="flex items-center gap-2 text-small font-medium text-white/85"><Repeat2 size={15} aria-hidden /> Due for review</p>
          <p className="mt-2 text-display tabular" style={{ fontFamily: "var(--font-display)", fontSize: "3.5rem" }}><CountUp value={totalDue} /></p>
          <p className="text-small text-white/85">{totalDue === 0 ? "All caught up" : "They show up in your plan as short recall tasks."}</p>
        </div>
        <div className="tile tile-ink animate-tile p-6" style={{ ["--d" as string]: "100ms" }}>
          <p className="text-small font-medium text-white/70">How memory works here</p>
          <ol className="mt-3 space-y-2 text-small text-white/90">
            <li className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#4fd8a8] text-caption font-semibold text-[#04231a]">1</span>Finish a study task and rate how well you know it.</li>
            <li className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#ffd24d] text-caption font-semibold text-[#2b2100]">2</span>Low rating? Review soon. High rating? Review later.</li>
            <li className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#f0568f] text-caption font-semibold">3</span>Each review is an active-recall task, not a re-read.</li>
          </ol>
        </div>
      </section>

      <section>
        <SectionHeader title="By subject" />
        {active.length === 0 ? (
          <EmptyState icon={NotebookPen} title="Nothing tracked yet" description="Add topics to a subject and rate how well you know them. They'll show up here." action={<Link href="/subjects" className="text-small font-medium text-accent hover:underline">Go to Subjects</Link>} />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {active.map(({ subject, progress, dueCount, lastStudied }, i) => (
              <li key={subject.id} className="animate-tile" style={{ ["--d" as string]: `${i * 80}ms` }}>
                <Link href={`/subjects/${subject.id}`} className={clsx("tile tile-lift group relative block p-5", `tile-${tileTone(i)}`)}>
                  <span className="flex items-center gap-2.5">
                    <span className="flex size-10 items-center justify-center rounded-full bg-white/85 text-[#1a2230]"><SubjectIcon icon={subject.icon} size={18} aria-hidden /></span>
                    <span className="min-w-0 flex-1 text-small font-medium">{subject.name}</span>
                    {dueCount > 0 && <span className="rounded-full bg-[#1a2230] px-2.5 py-0.5 text-caption font-medium text-white">{dueCount} due</span>}
                  </span>
                  <dl className="mt-5 grid grid-cols-4 gap-2 text-center">
                    {[["done", progress.completed], ["strong", progress.strong], ["weak", progress.weak], ["new", progress.notStarted]].map(([l, v]) => (
                      <div key={l as string}><dd className="text-h1 tabular" style={{ fontFamily: "var(--font-display)" }}>{v}</dd><dt className="text-caption text-[var(--tile-fg-2)]">{l}</dt></div>
                    ))}
                  </dl>
                  <p className="mt-3 text-caption text-[var(--tile-fg-2)]">{lastStudied ? `Last studied ${formatRelativeDate(lastStudied).toLowerCase()}` : "Not studied yet"}</p>
                  <ArrowButton className="absolute bottom-4 right-4 !size-9" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {untouched.length > 0 && active.length > 0 && <p className="mt-3 text-caption text-fg-3">No topics yet: {untouched.map((u) => u.subject.name).join(", ")}.</p>}
      </section>

      <section>
        <SectionHeader title="Recent reflections" />
        {recentLogs.length === 0 ? (
          <EmptyState icon={NotebookPen} title="No reflections yet" description="After you complete a study task, a one-line note about what you learned is saved here." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {recentLogs.map(({ log, topicName, subjectName }, i) => (
              <li key={log.id} className={clsx("tile animate-tile p-4", `tile-${i % 2 ? "yellow" : "pink"}`)} style={{ ["--d" as string]: `${i * 60}ms` }}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-caption font-semibold text-[var(--tile-fg-2)]">{subjectName}{topicName ? ` · ${topicName}` : ""}</p>
                  {log.confidence != null && <span className="rounded-full bg-white/80 px-2 py-0.5 text-caption font-medium text-[#1a2230]">{log.confidence}/5</span>}
                </div>
                {log.whatLearned && <p className="mt-2 text-small">&ldquo;{log.whatLearned}&rdquo;</p>}
                <p className="mt-2 text-meta text-[var(--tile-fg-2)]">{formatRelativeDate(log.date)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
