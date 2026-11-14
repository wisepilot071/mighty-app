import { authed, HttpError } from "@/lib/http";
import { pathId } from "@/lib/validate";
import { ownsCourse, readyNotesForCourse } from "@/lib/notes/access";
import { coursePdf, fileSafe } from "@/lib/notes/pdf";
import { toPdfNote } from "@/lib/notes/present";

/** Every ready session of one course in a single PDF. */
export const GET = authed<{ courseId: string }>(async (_req, user, { params }) => {
  const courseId = pathId(params.courseId);
  if (!(await ownsCourse(user.id, courseId))) throw new HttpError(404, "Not found");
  const rows = await readyNotesForCourse(user, courseId);
  const notes = rows.map(toPdfNote).filter((n): n is NonNullable<typeof n> => !!n);
  if (!notes.length) throw new HttpError(404, "No notes are ready for this subject yet.");
  const title = rows[0].courseTitle;
  const bytes = await coursePdf(title, notes);
  return new Response(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${fileSafe(title)}-class-notes.pdf"`, "Cache-Control": "private, no-store" },
  });
});
