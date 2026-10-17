import { requireCurrentUser } from "@/lib/current-user";
import { db, schema } from "@/lib/db";
import { extractCalendarEvents, isGeminiConfigured } from "@/lib/gemini";
import { nextWeekdayISO, todayISO } from "@/lib/time";

export async function POST(request: Request) {
  const user = await requireCurrentUser();

  if (!isGeminiConfigured()) {
    return Response.json({ error: "AI calendar reading isn't configured. Add events manually instead." }, { status: 503 });
  }

  const formData = await request.formData();
  const file = formData.get("image");
  if (!(file instanceof File)) {
    return Response.json({ error: "No image uploaded" }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const base64 = bytes.toString("base64");

  let extracted;
  try {
    extracted = await extractCalendarEvents(base64, file.type || "image/png");
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Could not read the calendar image" }, { status: 502 });
  }

  if (extracted.length === 0) {
    return Response.json({ events: [], message: "No events were detected in that image." });
  }

  const created = [];
  for (const e of extracted) {
    const date = e.date ?? (e.day ? nextWeekdayISO(e.day) : todayISO());
    const [row] = await db
      .insert(schema.calendarEvents)
      .values({
        userId: user.id,
        date,
        title: e.title,
        startTime: e.startTime,
        endTime: e.endTime,
        eventType: e.eventType,
        location: e.location ?? null,
        source: "OCR",
        confirmed: false,
      })
      .returning();
    created.push({ ...row, ocrConfidence: e.confidence });
  }

  return Response.json({ events: created });
}
