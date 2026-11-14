import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { NotesDoc, QualityReport } from "./types";

export interface PdfNote {
  courseTitle: string;
  instructor: string | null;
  sessionTitle: string;
  sessionDate: string | null;
  youtubeUrl: string;
  notes: NotesDoc;
  qualityScore: number | null;
  qualityGrade: string | null;
  quality: QualityReport | null;
  durationMin: number | null;
}

const W = 595.28;
const H = 841.89;
const M = 54;
const OCEAN = rgb(0.063, 0.376, 0.788);
const OCEAN_DARK = rgb(0.043, 0.247, 0.561);
const SUN = rgb(1, 0.722, 0);
const INK = rgb(0.17, 0.15, 0.22);
const MUTED = rgb(0.42, 0.4, 0.47);
const CREAM = rgb(1, 0.965, 0.91);
const LEAF = rgb(0.09, 0.7, 0.416);

/** The built-in PDF fonts only know Western characters, so anything else is swapped for a close plain one. */
function safe(s: string): string {
  return s
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/…/g, "...")
    .replace(/[→⇒]/g, "->")
    .replace(/←/g, "<-")
    .replace(/[   ]/g, " ")
    .replace(/•/g, "-")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/×/g, "x")
    .replace(/[^\x20-\x7e¡-ÿ]/g, "");
}

function wrap(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of safe(text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxW) line = next;
    else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const niceDate = (d: string | null) => {
  if (!d) return "";
  const dt = new Date(d + "T00:00:00Z");
  return isNaN(+dt) ? d : dt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};

class Writer {
  page!: PDFPage;
  y = 0;
  pageNo = 0;
  constructor(
    public doc: PDFDocument,
    public font: PDFFont,
    public bold: PDFFont,
    public footer: string
  ) {
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage([W, H]);
    this.pageNo++;
    this.y = H - M;
    this.page.drawRectangle({ x: 0, y: H - 7, width: W, height: 7, color: OCEAN });
    this.page.drawRectangle({ x: 0, y: H - 10, width: 90, height: 3, color: SUN });
    this.page.drawText(safe(this.footer), { x: M, y: 28, size: 8, font: this.font, color: MUTED });
  }
  need(h: number) {
    if (this.y - h < M) this.newPage();
  }
  gap(h: number) {
    this.y -= h;
  }
  text(t: string, o: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; indent?: number; lead?: number; maxW?: number } = {}) {
    const size = o.size ?? 10.5;
    const font = o.bold ? this.bold : this.font;
    const lead = o.lead ?? size * 1.42;
    const x = M + (o.indent ?? 0);
    for (const l of wrap(t, font, size, (o.maxW ?? W - 2 * M) - (o.indent ?? 0))) {
      this.need(lead);
      this.y -= lead;
      this.page.drawText(l, { x, y: this.y + size * 0.25, size, font, color: o.color ?? INK });
    }
  }
  bullet(t: string) {
    const size = 10.5;
    const lines = wrap(t, this.font, size, W - 2 * M - 16);
    lines.forEach((l, i) => {
      this.need(size * 1.45);
      this.y -= size * 1.45;
      if (i === 0) this.page.drawCircle({ x: M + 4, y: this.y + size * 0.55, size: 1.9, color: OCEAN });
      this.page.drawText(l, { x: M + 16, y: this.y + size * 0.25, size, font: this.font, color: INK });
    });
    this.y -= 2.5;
  }
  heading(t: string) {
    this.need(46);
    this.gap(12);
    this.text(t, { size: 13.5, bold: true, color: OCEAN_DARK, lead: 18 });
    this.page.drawRectangle({ x: M, y: this.y - 3, width: 28, height: 2.2, color: SUN });
    this.gap(5);
  }
}

/** Draws one note's pages into `doc`. */
async function drawNote(doc: PDFDocument, n: PdfNote, font: PDFFont, bold: PDFFont) {
  const w = new Writer(doc, font, bold, `StudyNest class notes  |  ${n.courseTitle}  |  ${n.sessionTitle}`);

  // title block
  w.page.drawRectangle({ x: M - 14, y: w.y - 92, width: W - 2 * M + 28, height: 98, color: CREAM, borderColor: rgb(0.94, 0.89, 0.78), borderWidth: 1 });
  w.gap(6);
  w.text(n.courseTitle.toUpperCase(), { size: 8.5, bold: true, color: MUTED, lead: 11 });
  w.text(n.notes.title, { size: 19, bold: true, color: OCEAN_DARK, lead: 24, maxW: W - 2 * M - 20 });
  const meta = [n.sessionTitle, niceDate(n.sessionDate), n.durationMin ? `${n.durationMin} min` : "", n.instructor ?? ""].filter(Boolean).join("   |   ");
  w.text(meta, { size: 9.5, color: MUTED, lead: 14 });
  if (n.qualityScore !== null) {
    const label = `Notes quality ${n.qualityScore}/100 - ${n.qualityGrade}`;
    const lw = bold.widthOfTextAtSize(label, 8.5) + 14;
    const by = w.y - 22;
    w.page.drawRectangle({ x: M, y: by, width: lw, height: 16, color: (n.qualityScore ?? 0) >= 75 ? LEAF : SUN });
    w.page.drawText(label, { x: M + 7, y: by + 4.5, size: 8.5, font: bold, color: rgb(1, 1, 1) });
  }
  w.y -= 52;

  w.heading("The class in brief");
  w.text(n.notes.recap, { size: 11 });

  for (const s of n.notes.sections) {
    w.heading(s.heading);
    for (const p of s.points) w.bullet(p);
  }

  if (n.notes.keyTerms.length) {
    w.heading("Key terms");
    for (const k of n.notes.keyTerms) {
      const termW = bold.widthOfTextAtSize(safe(k.term) + ": ", 10.5);
      const lines = wrap(k.meaning, font, 10.5, W - 2 * M - 16 - termW);
      w.need(16);
      w.y -= 15;
      w.page.drawCircle({ x: M + 4, y: w.y + 3.5, size: 1.9, color: SUN });
      w.page.drawText(safe(k.term) + ":", { x: M + 16, y: w.y + 2.6, size: 10.5, font: bold, color: INK });
      if (lines[0]) w.page.drawText(lines[0], { x: M + 16 + termW, y: w.y + 2.6, size: 10.5, font, color: INK });
      for (const l of lines.slice(1)) {
        w.need(15);
        w.y -= 15;
        w.page.drawText(l, { x: M + 16 + termW, y: w.y + 2.6, size: 10.5, font, color: INK });
      }
      w.gap(2.5);
    }
  }

  if (n.notes.nextSteps.length) {
    w.heading("Next steps");
    for (const s of n.notes.nextSteps) w.bullet(s);
  }
  if (n.notes.revisionQuestions.length) {
    w.heading("Check yourself");
    n.notes.revisionQuestions.forEach((q, i) => w.text(`${i + 1}.  ${q}`, { indent: 4, lead: 15 }));
  }

  w.gap(14);
  w.need(40);
  w.text("Recording", { size: 9, bold: true, color: MUTED, lead: 12 });
  w.text(n.youtubeUrl, { size: 9, color: OCEAN, lead: 12 });
  w.text("Written from the class recording. If something looks off, check it against the video.", { size: 8.5, color: MUTED, lead: 12 });

  // page numbers (now that the count is known)
  const pages = doc.getPages().slice(-w.pageNo);
  pages.forEach((p, i) => p.drawText(`${i + 1} / ${pages.length}`, { x: W - M - 30, y: 28, size: 8, font, color: MUTED }));
}

async function fonts(doc: PDFDocument) {
  return { font: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };
}

export async function notePdf(n: PdfNote): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(safe(`${n.courseTitle} - ${n.notes.title}`));
  doc.setAuthor("StudyNest");
  const { font, bold } = await fonts(doc);
  await drawNote(doc, n, font, bold);
  return doc.save();
}

/** Every session of a course in one PDF, oldest first, with a cover page. */
export async function coursePdf(courseTitle: string, notes: PdfNote[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(safe(`${courseTitle} - class notes`));
  doc.setAuthor("StudyNest");
  const { font, bold } = await fonts(doc);
  const cover = doc.addPage([W, H]);
  cover.drawRectangle({ x: 0, y: H - 260, width: W, height: 260, color: OCEAN });
  cover.drawRectangle({ x: 0, y: H - 266, width: 140, height: 6, color: SUN });
  let y = H - 120;
  for (const l of wrap(courseTitle, bold, 26, W - 2 * M)) {
    cover.drawText(l, { x: M, y, size: 26, font: bold, color: rgb(1, 1, 1) });
    y -= 32;
  }
  cover.drawText("Class notes", { x: M, y: y - 4, size: 13, font, color: rgb(1, 0.94, 0.76) });
  let ty = H - 320;
  cover.drawText("In this pack", { x: M, y: ty, size: 11, font: bold, color: OCEAN_DARK });
  ty -= 22;
  notes.forEach((n, i) => {
    const line = `${i + 1}.  ${n.sessionTitle}${n.sessionDate ? ` (${niceDate(n.sessionDate)})` : ""} - ${n.notes.title}`;
    for (const l of wrap(line, font, 10.5, W - 2 * M)) {
      cover.drawText(l, { x: M, y: ty, size: 10.5, font, color: INK });
      ty -= 15;
    }
    ty -= 3;
  });
  cover.drawText("StudyNest", { x: M, y: 40, size: 9, font: bold, color: MUTED });
  for (const n of notes) await drawNote(doc, n, font, bold);
  return doc.save();
}

export const fileSafe = (s: string) => s.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "notes";
