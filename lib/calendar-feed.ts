/**
 * A private calendar link (iCalendar feed) the student can add to Google Calendar or their phone's calendar.
 *
 * The link holds a secret: HMAC(server key, user id + a random salt). Only its SHA-256 is stored, for looking the
 * student up; the salt lets Settings show the same link again. Making a new link changes the salt, so the old link
 * stops working at once. The feed only ever contains that one student's own classes, planned hours and deadlines.
 */
import { createHmac } from "crypto";
import { and, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "./db";
import type { User } from "./auth";
import { randomToken, sha256 } from "./crypto";
import { getSnapshot } from "./snapshot";
import { cleanCourseTitle } from "./nexus-sync";
import { addDaysISO, todayISO } from "./time";

function hmacKey(): Buffer {
  const raw = process.env.TOKEN_ENC_KEY;
  if (!raw) throw new Error("TOKEN_ENC_KEY is not set");
  // a separate key for this purpose, derived from the server key
  return createHmac("sha256", Buffer.from(raw, "base64")).update("studynest calendar feed v1").digest();
}

const tokenFor = (userId: string, salt: string) => createHmac("sha256", hmacKey()).update(`${userId}:${salt}`).digest("base64url");

/** The student's current feed secret, or null when calendar sync is off. */
export function currentFeedToken(user: Pick<User, "id" | "calendarFeedSalt" | "calendarFeedHash">): string | null {
  if (!user.calendarFeedSalt || !user.calendarFeedHash) return null;
  return tokenFor(user.id, user.calendarFeedSalt);
}

/** Turns sync on, or replaces the link with a new one (the old one stops working). */
export async function newFeedToken(userId: string): Promise<string> {
  const salt = randomToken(18);
  const token = tokenFor(userId, salt);
  await db.update(schema.users).set({ calendarFeedSalt: salt, calendarFeedHash: sha256(token), updatedAt: new Date().toISOString() }).where(eq(schema.users.id, userId));
  return token;
}

export async function disableFeed(userId: string) {
  await db.update(schema.users).set({ calendarFeedSalt: null, calendarFeedHash: null, updatedAt: new Date().toISOString() }).where(eq(schema.users.id, userId));
}

/** Who a feed secret belongs to, or null. */
export async function userForFeedToken(token: string): Promise<User | null> {
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return null;
  const [user] = await db.select().from(schema.users).where(eq(schema.users.calendarFeedHash, sha256(token))).limit(1);
  return user ?? null;
}

export const feedPath = (token: string) => `/api/ical/${token}.ics`;

// ───────────────────────── iCalendar text

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines longer than 75 bytes are folded, as the format requires. */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
/** A date and HH:mm in India time, as a moment. */
const ist = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+05:30`);

interface Ev {
  uid: string;
  start: Date;
  end: Date;
  title: string;
  description?: string;
  location?: string | null;
  alarmMinutes?: number;
}

export async function buildFeed(user: User): Promise<string> {
  const today = todayISO();
  const from = addDaysISO(today, -14);
  const to = addDaysISO(today, 60);

  const [classes, hours, tasks, subjects, snap] = await Promise.all([
    db.select().from(schema.calendarEvents).where(and(eq(schema.calendarEvents.userId, user.id), eq(schema.calendarEvents.confirmed, true), gte(schema.calendarEvents.date, from), lte(schema.calendarEvents.date, to))),
    db.select().from(schema.planHours).where(and(eq(schema.planHours.userId, user.id), gte(schema.planHours.date, from), lte(schema.planHours.date, to))),
    db.select().from(schema.tasks).where(and(eq(schema.tasks.userId, user.id), gte(schema.tasks.scheduledDate, from), lte(schema.tasks.scheduledDate, to))),
    db.select({ id: schema.subjects.id, name: schema.subjects.name }).from(schema.subjects).where(eq(schema.subjects.userId, user.id)),
    getSnapshot(user.id),
  ]);
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));

  const events: Ev[] = [];
  for (const c of classes) {
    events.push({ uid: `class-${c.id}`, start: ist(c.date, c.startTime), end: ist(c.date, c.endTime), title: c.eventType === "CLASS" ? cleanCourseTitle(c.title) : c.title, location: c.location, alarmMinutes: 15 });
  }
  for (const h of hours) {
    const subject = h.subjectId ? subjectName.get(h.subjectId) : null;
    const title = `${h.done ? "✓ " : ""}Study: ${subject ?? "own plan"}`;
    events.push({ uid: `hour-${h.id}`, start: ist(h.date, h.start), end: ist(h.date, h.end), title, description: h.note || undefined, alarmMinutes: 10 });
  }
  for (const t of tasks) {
    if (!t.scheduledDate || !t.scheduledStart) continue;
    const start = ist(t.scheduledDate, t.scheduledStart);
    const end = t.scheduledEnd ? ist(t.scheduledDate, t.scheduledEnd) : new Date(start.getTime() + t.estimatedMinutes * 60e3);
    events.push({ uid: `task-${t.id}`, start, end, title: `${t.status === "COMPLETED" ? "✓ " : ""}${t.title}`, description: t.description ?? undefined, alarmMinutes: 10 });
  }
  for (const u of snap?.unsubmitted ?? []) {
    if (!u.dueAt) continue;
    const due = new Date(u.dueAt);
    if (Number.isNaN(due.getTime())) continue;
    events.push({ uid: `due-${sha256(`${u.title}|${u.dueAt}`).slice(0, 24)}`, start: new Date(due.getTime() - 30 * 60e3), end: due, title: `Due: ${u.title}`, description: [u.course ? cleanCourseTitle(u.course) : null, "Not submitted yet on Nexus."].filter(Boolean).join("\n"), alarmMinutes: 24 * 60 });
  }

  const stamp = utc(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StudyNest//Study plan//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(`StudyNest · ${user.name.split(" ")[0]}`)}`,
    "X-WR-TIMEZONE:Asia/Kolkata",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const e of events) {
    if (!(e.end > e.start)) continue;
    lines.push("BEGIN:VEVENT", `UID:${e.uid}@studynest`, `DTSTAMP:${stamp}`, `DTSTART:${utc(e.start)}`, `DTEND:${utc(e.end)}`, `SUMMARY:${esc(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.alarmMinutes) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${e.alarmMinutes}M`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
