import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Clock, Download, FileText } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { sessionsForCourse } from "@/lib/notes/access";
import { pathId } from "@/lib/validate";
import { STATUS_LABEL } from "@/lib/notes/types";
import { Badge, Card, EmptyState, PageHeader, linkButtonClass } from "@/components/ui";
import { QualityBadge } from "@/components/notes/Quality";
import { NotesRefresher } from "@/components/notes/NotesRefresher";

export const metadata: Metadata = { title: "Notes" };
export const dynamic = "force-dynamic";

const niceDate = (d: string | null) => (d ? new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : "");

export default async function CourseNotesPage({ params }: { params: Promise<{ courseId: string }> }) {
  const user = await requireUser();
  let courseId: string;
  try {
    courseId = pathId((await params).courseId);
  } catch {
    notFound();
  }
  const data = await sessionsForCourse(user, courseId);
  if (!data) notFound();
  const ready = data.sessions.filter((s) => s.status === "READY");
  const working = data.sessions.some((s) => s.status !== "READY" && s.status !== "FAILED");
  return (
    <div className="space-y-6">
      <Link href="/notes" className="inline-flex items-center gap-1 text-small font-semibold text-fg-2 hover:text-fg">
        <ChevronLeft size={16} aria-hidden /> All subjects
      </Link>
      <PageHeader
        title={data.course.name}
        scene="desk"
        description={ready.length ? `${ready.length} ${ready.length === 1 ? "class" : "classes"} of notes. New ones appear after each class.` : "Notes appear here after each class has been recorded."}
        actions={<NotesRefresher working={working} />}
      />
      {ready.length > 0 && (
        <a href={`/api/notes/course/${courseId}/pdf`} download className={linkButtonClass("secondary", "sm") + " w-fit"}>
          <Download size={14} aria-hidden /> Download all as one PDF
        </a>
      )}
      {data.sessions.length === 0 ? (
        <EmptyState icon={Clock} title="No recordings yet" description="When this class's recordings are posted on Nexus, their notes will be written here." />
      ) : (
        <ul className="space-y-3">
          {data.sessions.map((s) => {
            const isReady = s.status === "READY";
            const inner = (
              <Card variant={isReady ? "interactive" : "flat"}>
                <div className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sunken text-fg-2">
                    <FileText size={18} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-caption text-fg-3">
                      {s.sessionTitle}
                      {s.sessionDate && ` · ${niceDate(s.sessionDate)}`}
                      {s.durationMin ? ` · ${s.durationMin} min` : ""}
                    </p>
                    <h2 className="text-h3 leading-snug">{isReady && s.title ? s.title : s.sessionTitle}</h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {isReady ? <QualityBadge score={s.qualityScore} grade={s.qualityGrade} /> : <Badge tone={s.status === "FAILED" ? "danger" : "info"}>{STATUS_LABEL[s.status] ?? s.status}</Badge>}
                    </div>
                  </div>
                  {isReady && <ChevronRight size={18} className="shrink-0 text-fg-3" aria-hidden />}
                </div>
              </Card>
            );
            return <li key={s.id}>{isReady ? <Link href={`/notes/${courseId}/${s.id}`} className="block">{inner}</Link> : inner}</li>;
          })}
        </ul>
      )}
    </div>
  );
}
