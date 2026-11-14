import type { NoteRow } from "./access";
import type { PdfNote } from "./pdf";
import type { NotesDoc, QualityReport } from "./types";

/** A stored row as the notes document, or null when it is not a finished, published set of notes. */
export function toPdfNote(row: NoteRow): PdfNote | null {
  if (row.status !== "READY" || !row.notes) return null;
  return {
    courseTitle: row.courseTitle,
    instructor: row.instructor,
    sessionTitle: row.sessionTitle,
    sessionDate: row.sessionDate,
    youtubeUrl: row.youtubeUrl,
    notes: row.notes as NotesDoc,
    qualityScore: row.qualityScore,
    qualityGrade: row.qualityGrade,
    quality: (row.quality as QualityReport | null) ?? null,
    durationMin: row.durationMin,
  };
}
