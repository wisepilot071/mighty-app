import { generate } from "./ai";

const PROMPT = `This is the slide deck for one university class. Write out the text of every slide, in order, as "Slide N" followed by what is on it.

- Keep every term, definition, framework and its parts, name, date, and every figure, including numbers in tables and labelled charts.
- For a chart or diagram, add one line saying what it shows, using its labels and values.
- Keep case details and exercise instructions word for word.
- Skip purely decorative images and repeated headers or footers.
- Do not summarise, interpret or comment. Output only the slide text.`;

const MAX_BYTES = 18 * 1024 * 1024;

/** Reads a PDF slide deck and returns its text slide by slide. */
export async function extractDeckText(pdf: Uint8Array | Buffer): Promise<string> {
  if (pdf.byteLength > MAX_BYTES) throw new Error("That deck is too large to read (over 18 MB).");
  const text = (
    await generate([{ role: "user", parts: [{ text: PROMPT }, { inlineData: { data: Buffer.from(pdf).toString("base64"), mimeType: "application/pdf" } }] }], { temperature: 0 })
  ).trim();
  if (text.length < 200) throw new Error("No readable text came out of that deck.");
  return text.slice(0, 80_000);
}
