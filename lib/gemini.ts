import { GoogleGenAI, Type } from "@google/genai";

export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";
const MODEL = GEMINI_MODEL;

export function isGeminiConfigured(): boolean {
  return !!process.env.GEMINI_API_KEY;
}

export function getClient(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not set");
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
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
  const response = await ai.models.generateContent({
    model: MODEL,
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
  });

  const text = response.text;
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    return (parsed.events ?? []) as ExtractedCalendarEvent[];
  } catch {
    throw new Error("Could not parse calendar events from the image response");
  }
}
