import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, NotebookText } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { myNoteCourses, recentNotes } from "@/lib/notes/access";
import { FreshNotes } from "@/components/notes/FreshNotes";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { NotesRefresher } from "@/components/notes/NotesRefresher";

export const metadata: Metadata = { title: "Notes" };
export const dynamic = "force-dynamic";

export default async function NotesPage() {
  const user = await requireUser();
  const [courses, fresh] = await Promise.all([myNoteCourses(user), recentNotes(user, 4)]);
  const working = courses.some((c) => c.total > c.ready);
  return (
    <div className="space-y-6">
      <PageHeader title="Notes" emoji="📝" description={`Class notes for every subject in ${user.currentTerm ?? "your term"}, written from the recordings. New notes are made every evening at 7:00 PM (India time).`} actions={<NotesRefresher working={working} />} />
      <FreshNotes notes={fresh} />
      {courses.length > 0 && <h2 className="section-title text-h3">Every subject</h2>}
      {courses.length === 0 ? (
        <EmptyState icon={NotebookText} title="No subjects yet" description="Your subjects come from Nexus. Connect Nexus in Settings and they will appear here." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {courses.map((c) => (
            <li key={c.courseId}>
              <Link href={`/notes/${c.courseId}`} className="block">
                <Card variant="interactive" className="lift-soft h-full">
                  <div className="flex items-start gap-3">
                    <span className="mt-1 size-3 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-h3 leading-snug">{c.name}</h2>
                      {c.instructor && <p className="text-caption text-fg-3">{c.instructor}</p>}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {c.ready > 0 ? <Badge tone="success">{c.ready} {c.ready === 1 ? "class" : "classes"} of notes</Badge> : <Badge>No notes yet</Badge>}
                        {c.total > c.ready && <Badge tone="info">{c.total - c.ready} on the way</Badge>}
                      </div>
                    </div>
                    <ChevronRight size={18} className="mt-1 shrink-0 text-fg-3" aria-hidden />
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
