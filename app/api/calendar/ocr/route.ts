import { db, schema } from "@/lib/db";
import { extractCalendarEvents, isGeminiConfigured } from "@/lib/gemini";
import { authed, HttpError, rateLimit } from "@/lib/http";
import { nextWeekdayISO, todayISO } from "@/lib/time";

const MAX_BYTES = 8 * 1024 * 1024;

export const POST = authed(async (request, user) => {
  if (!isGeminiConfigured()) throw new HttpError(503, "AI calendar reading isn't configured. Add events manually instead.");
  await rateLimit(`ocr:${user.id}`, 12, 3600);

  const formData = await request.formData();
  const file = formData.get("image");
  if (!(file instanceof File)) throw new HttpError(400, "No image uploaded");
  if (!file.type.startsWith("image/")) throw new HttpError(400, "Please upload an image.");
  if (file.size > MAX_BYTES) throw new HttpError(413, "That image is too large. Try one under 8 MB.");

  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  let extracted;
  try {
    extracted = await extractCalendarEvents(base64, file.type || "image/png");
  } catch {
    throw new HttpError(502, "Could not read the calendar image. Try a clearer screenshot.");
  }
  if (extracted.length === 0) return Response.json({ events: [], message: "No events were detected in that image." });

  const created = [];
  for (const e of extracted.slice(0, 80)) {
    const date = e.date ?? (e.day ? nextWeekdayISO(e.day) : todayISO());
    const [row] = await db
      .insert(schema.calendarEvents)
      .values({ userId: user.id, date, title: e.title, startTime: e.startTime, endTime: e.endTime, eventType: e.eventType, location: e.location ?? null, source: "OCR", confirmed: false })
      .returning();
    created.push({ ...row, ocrConfidence: e.confidence });
  }
  return Response.json({ events: created });
});
