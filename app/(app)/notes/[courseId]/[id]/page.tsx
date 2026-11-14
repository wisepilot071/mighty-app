import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ExternalLink, ListChecks, HelpCircle, BookMarked } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { noteForUser } from "@/lib/notes/access";
import { pathId } from "@/lib/validate";
import type { NotesDoc, QualityReport } from "@/lib/notes/types";
import { Card, SectionHeader } from "@/components/ui";
import { QualityDetails } from "@/components/notes/Quality";
import { PdfCard } from "@/components/notes/PdfCard";

export const metadata: Metadata = { title: "Class notes" };
export const dynamic = "force-dynamic";

const niceDate = (d: string | null) => (d ? new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : "");

export default async function NotePage({ params }: { params: Promise<{ courseId: string; id: string }> }) {
  const user = await requireUser();
  const p = await params;
  let id: string;
  try {
    id = pathId(p.id);
  } catch {
    notFound();
  }
  const row = await noteForUser(user, id);
  if (!row || row.status !== "READY" || !row.notes || row.courseId !== p.courseId) notFound();
  const n = row.notes as NotesDoc;
  const q = row.quality as QualityReport | null;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={`/notes/${row.courseId}`} className="inline-flex items-center gap-1 text-small font-semibold text-fg-2 hover:text-fg">
        <ChevronLeft size={16} aria-hidden /> {row.courseTitle}
      </Link>

      <header>
        <p className="text-caption font-bold uppercase tracking-wide text-fg-3">
          {row.sessionTitle}
          {row.sessionDate && ` · ${niceDate(row.sessionDate)}`}
          {row.durationMin ? ` · ${row.durationMin} min` : ""}
        </p>
        <h1 className="mt-1 text-display">{n.title}</h1>
        {row.instructor && <p className="mt-1 text-small text-fg-2">with {row.instructor}</p>}
      </header>

      {q && row.qualityScore !== null && row.qualityGrade && <QualityDetails quality={q} score={row.qualityScore} grade={row.qualityGrade} />}

      <Card variant="accent" padding="lg">
        <h2 className="text-h3">The class in brief</h2>
        <p className="mt-2 text-body leading-relaxed">{n.recap}</p>
      </Card>

      <div className="space-y-4">
        {n.sections.map((s, i) => (
          <Card key={i} padding="lg">
            <h2 className="flex items-start gap-3 text-h2">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-small font-extrabold text-accent">{i + 1}</span>
              {s.heading}
            </h2>
            <ul className="mt-3 space-y-2.5 pl-10">
              {s.points.map((pt, j) => (
                <li key={j} className="relative text-body leading-relaxed before:absolute before:-left-4 before:top-[0.7em] before:size-1.5 before:rounded-full before:bg-accent">
                  {pt}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      {n.keyTerms.length > 0 && (
        <section>
          <SectionHeader title="Key terms" />
          <Card padding="lg">
            <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {n.keyTerms.map((k, i) => (
                <div key={i}>
                  <dt className="flex items-center gap-1.5 text-small font-extrabold">
                    <BookMarked size={14} className="text-sun-dark" aria-hidden /> {k.term}
                  </dt>
                  <dd className="mt-0.5 text-small text-fg-2">{k.meaning}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </section>
      )}

      {n.nextSteps.length > 0 && (
        <section>
          <SectionHeader title="Next steps" />
          <Card padding="lg">
            <ul className="space-y-2">
              {n.nextSteps.map((s, i) => (
                <li key={i} className="flex items-start gap-2.5 text-body">
                  <ListChecks size={16} className="mt-1 shrink-0 text-leaf" aria-hidden /> {s}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {n.revisionQuestions.length > 0 && (
        <section>
          <SectionHeader title="Check yourself" description="Try these without looking, then check against the notes." />
          <Card padding="lg">
            <ol className="space-y-2.5">
              {n.revisionQuestions.map((s, i) => (
                <li key={i} className="flex items-start gap-2.5 text-body">
                  <HelpCircle size={16} className="mt-1 shrink-0 text-ocean" aria-hidden /> {s}
                </li>
              ))}
            </ol>
          </Card>
        </section>
      )}

      <PdfCard id={row.id} title={n.title} />

      <p className="pb-4 text-center text-caption text-fg-3">
        Written from the class recording.{" "}
        <a href={row.youtubeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
          Watch it on YouTube <ExternalLink size={12} aria-hidden />
        </a>
      </p>
    </div>
  );
}
