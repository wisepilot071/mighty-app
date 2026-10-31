import Link from "next/link";
import clsx from "clsx";
import { BookOpenCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/current-user";
import { getSubjects, getSubjectProgress } from "@/lib/data";
import { ArrowButton, PageHeader, tileTone } from "@/components/ui";
import { SubjectIcon } from "@/components/SubjectIcon";
import { Mascot } from "@/components/dash/Mascot";

export const dynamic = "force-dynamic";

export default async function SubjectsPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const subjects = await getSubjects(user.id);
  const withProgress = await Promise.all(subjects.map(async (s) => ({ subject: s, progress: await getSubjectProgress(s.id) })));
  const empty = withProgress.filter((w) => w.progress.total === 0).length;
  const weak = withProgress.reduce((n, w) => n + w.progress.weak, 0);

  const lines = [
    weak > 0 ? `${weak} weak topic${weak === 1 ? "" : "s"} need love. Tap a subject to rate them.` : "Rate a topic after you study it. That's how I time your reviews.",
    empty > 0 ? `${empty} subject${empty === 1 ? " is" : "s are"} still empty. Add your syllabus to unlock progress.` : "Every subject has topics. Nice and organised!",
    "Tip: the plan gets smarter the more topics you rate.",
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Subjects" emoji="📚" description={`${subjects.length} subjects. Open one to manage topics and track what you actually know.`} />
      <Mascot lines={lines} />
      <ul className="grid gap-4 sm:grid-cols-2">
        {withProgress.map(({ subject, progress }, i) => (
          <li key={subject.id} className="animate-tile" style={{ ["--d" as string]: `${i * 70}ms` }}>
            <Link href={`/subjects/${subject.id}`} className={clsx("tile tile-lift group relative block min-h-44 p-5", `tile-${tileTone(i)}`)}>
              <span className="flex items-center gap-2.5">
                <span className="flex size-11 items-center justify-center rounded-full bg-white/85 text-[#1a2230]"><SubjectIcon icon={subject.icon} size={19} aria-hidden /></span>
                <span className="text-small font-medium">{subject.name}</span>
              </span>
              {(subject.priority === "P0" || subject.priority === "P1") && (
                <span className="mt-3 inline-flex items-center rounded-full bg-black/10 px-2.5 py-0.5 text-caption font-medium">{subject.priority === "P0" ? "Focus subject" : "Extra work"}</span>
              )}
              <span className="mt-3 flex items-center gap-1.5 text-caption text-[var(--tile-fg-2)]"><BookOpenCheck size={13} aria-hidden />{progress.total === 0 ? "no topics yet" : `${progress.completed}/${progress.total} topics`}{progress.weak > 0 && ` · ${progress.weak} weak`}</span>
              <span className="mt-0.5 block text-h1 leading-tight">{progress.total === 0 ? "Add your syllabus" : `${progress.progressPct}% done`}</span>
              <span className="mt-3 block h-2 overflow-hidden rounded-full bg-black/10" role="progressbar" aria-valuenow={progress.progressPct} aria-valuemin={0} aria-valuemax={100} aria-label={`${subject.name} progress`}>
                <span className="block h-full rounded-full bg-[#1a2230] transition-[width] duration-1000" style={{ width: `${Math.max(3, progress.progressPct)}%` }} />
              </span>
              <ArrowButton className="absolute right-4 top-4" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
