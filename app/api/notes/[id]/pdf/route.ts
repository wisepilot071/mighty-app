import { authed } from "@/lib/http";
import { HttpError } from "@/lib/http";
import { pathId } from "@/lib/validate";
import { noteForUser } from "@/lib/notes/access";
import { fileSafe, notePdf } from "@/lib/notes/pdf";
import { toPdfNote } from "@/lib/notes/present";

/** One class's notes as a PDF. `?inline=1` shows it in the page instead of downloading it. */
export const GET = authed<{ id: string }>(async (req, user, { params }) => {
  const row = await noteForUser(user, pathId(params.id));
  const note = row && toPdfNote(row);
  if (!row || !note) throw new HttpError(404, "Not found");
  const bytes = await notePdf(note);
  const inline = new URL(req.url).searchParams.get("inline") === "1";
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${fileSafe(`${row.courseTitle}-${row.sessionTitle}`)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
});
