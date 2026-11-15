import { GoogleGenAI, Type } from "@google/genai";

export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";

export function isGeminiConfigured(): boolean {
  return !!process.env.GEMINI_API_KEY;
}

export function getClient(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not set");
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

/**
 * The free plan gives every model its own small daily allowance, shared by every student. Interactive features
 * (chat, calendar screenshots) try each model in turn, so one spent model does not switch the feature off.
 */
export function interactiveModels(): string[] {
  const extra = (process.env.GEMINI_FALLBACK_MODELS ?? "gemini-3.7-flash,gemini-3.8-flash,gemini-3.5-flash").split(",").map((s) => s.trim());
  return [...new Set([GEMINI_MODEL, ...extra].filter(Boolean))];
}

/** The daily allowance of a model is used up (or the model was retired), so the next model should be tried. */
export function isSpentOrGone(err: unknown): boolean {
  const msg = String((err as Error)?.message ?? err);
  return /RESOURCE_EXHAUSTED|"code":429|quota/i.test(msg) || /"code":404|no longer available|is not found/i.test(msg);
}

/** Every model is spent for today. */
export class AiAllowanceSpent extends Error {
  constructor() {
    super("AI allowance spent for today");
  }
}

/** When the free allowance comes back: midnight in California, said in India time ("1:30 PM"). */
export function allowanceBackAt(now = new Date()): string {
  const la = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const msToMidnight = (24 * 60 - (la.getHours() * 60 + la.getMinutes())) * 60_000 - la.getSeconds() * 1000;
  const back = new Date(now.getTime() + msToMidnight);
  return back.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase();
}

/** Every model is busy right now (a per-minute limit), not spent for the day. */
export class AiBusy extends Error {
  constructor() {
    super("AI service busy");
  }
}

/** Runs one call on each model in turn until one has allowance left. */
export async function withModelFallback<T>(call: (model: string) => Promise<T>): Promise<T> {
  let limited = false;
  let daily = false;
  for (const model of interactiveModels()) {
    try {
      return await call(model);
    } catch (err) {
      if (!isSpentOrGone(err)) throw err;
      const msg = String((err as Error)?.message ?? err);
      if (/RESOURCE_EXHAUSTED|"code":429|quota/i.test(msg)) {
        limited = true;
        if (/PerDay|per day|daily/i.test(msg)) daily = true;
      }
    }
  }
  if (daily) throw new AiAllowanceSpent();
  if (limited) throw new AiBusy();
  throw new Error("No AI model is available");
}

export interface ExtractedCalendarEvent {
  date: string | null; // YYYY-MM-DD if determinable, else null
  day: string | null; // e.g. "Monday"
  title: string;
  startTime: string; // HH:mm 24h
  endTime: string; // HH:mm 24h
  location: string | null;
  eventType: "CLASS" | "MEETING" | "PERSONAL" | "OTHER";
  confidence: "HIGH" | "LOW";
}

const EVENT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    events: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          date: { type: Type.STRING, nullable: true, description: "YYYY-MM-DD if a date or day name lets you infer it, else null" },
          day: { type: Type.STRING, nullable: true, description: "Day of week if shown, e.g. Monday" },
          title: { type: Type.STRING },
          startTime: { type: Type.STRING, description: "24-hour HH:mm" },
          endTime: { type: Type.STRING, description: "24-hour HH:mm" },
          location: { type: Type.STRING, nullable: true },
          eventType: { type: Type.STRING, enum: ["CLASS", "MEETING", "PERSONAL", "OTHER"] },
          confidence: { type: Type.STRING, enum: ["HIGH", "LOW"], description: "LOW if any field was hard to read or ambiguous" },
        },
        required: ["title", "startTime", "endTime", "eventType", "confidence"],
      },
    },
  },
  required: ["events"],
};

const PROMPT = `You are reading a screenshot of a college student's daily/weekly calendar or timetable.
Extract every scheduled event you can see: classes, meetings, appointments, gym, personal commitments — anything with a time.
For each event, capture: date (YYYY-MM-DD if inferable from the image, otherwise null), day of week if visible, title/name, start time and end time in 24-hour HH:mm format, location if visible, and a best-guess event type (CLASS, MEETING, PERSONAL, or OTHER).
If any field is unclear, blurry, or ambiguous, still make your best guess but set confidence to "LOW" for that event so a human can double check it. Set confidence to "HIGH" only when you are confident about every field.
Do not invent events that aren't visible in the image. Return only what you can actually see.`;

export async function extractCalendarEvents(
  base64Data: string,
  mimeType: string
): Promise<ExtractedCalendarEvent[]> {
  const ai = getClient();
  const response = await withModelFallback((model) => ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [{ text: PROMPT }, { inlineData: { data: base64Data, mimeType } }],
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: EVENT_SCHEMA,
    },
  }));

  const text = response.text;
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    return (parsed.events ?? []) as ExtractedCalendarEvent[];
  } catch {
    throw new Error("Could not parse calendar events from the image response");
  }
}
