export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function toHHMM(mins: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(mins)));
  const h = Math.floor(clamped / 60) % 24;
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatMinutes(mins: number): string {
  if (mins <= 0) return "0m";
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatHHMMForDisplay(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

/**
 * Formats a timestamp as local clock time without going through
 * `toLocaleTimeString` — that API's default locale can differ between the
 * Node SSR runtime and the browser, which produces a real hydration mismatch
 * (server "11:02 am" vs client "11:02 AM") rather than just a cosmetic diff.
 */
export function formatTimeOfDay(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return formatHHMMForDisplay(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
}

export interface Interval {
  start: number; // minutes since midnight
  end: number;
}

export function mergeIntervals(intervals: Interval[]): Interval[] {
  const sorted = [...intervals].filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const cur of sorted) {
    const last = merged[merged.length - 1];
    if (last && cur.start <= last.end) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

/** Subtract `busy` intervals from a single [start, end] window, returning free sub-intervals. */
export function subtractIntervals(window: Interval, busy: Interval[]): Interval[] {
  const merged = mergeIntervals(busy);
  const free: Interval[] = [];
  let cursor = window.start;
  for (const b of merged) {
    const bs = Math.max(b.start, window.start);
    const be = Math.min(b.end, window.end);
    if (bs >= window.end) break;
    if (be <= window.start) continue;
    if (bs > cursor) {
      free.push({ start: cursor, end: bs });
    }
    cursor = Math.max(cursor, be);
  }
  if (cursor < window.end) {
    free.push({ start: cursor, end: window.end });
  }
  return free;
}

// Mesa runs on India time. Servers (and students' laptops) may be set to anything else, so "today" is always IST.
const IST_MS = 5.5 * 3600e3;
export const istDate = (d: Date | string) => new Date(new Date(d).getTime() + IST_MS).toISOString().slice(0, 10);
export const istTime = (d: Date | string) => new Date(new Date(d).getTime() + IST_MS).toISOString().slice(11, 16);
/** "YYYY-MM-DDTHH:mm" in IST */
export const istNow = () => new Date(Date.now() + IST_MS).toISOString().slice(0, 16);

export function todayISO(): string {
  return istDate(new Date());
}

export function nowHHMM(): string {
  return istTime(new Date());
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function daysBetween(fromISO: string, toISO: string): number {
  const a = new Date(fromISO + "T00:00:00").getTime();
  const b = new Date(toISO + "T00:00:00").getTime();
  return Math.round((b - a) / 86400000);
}

export function weekdayLabel(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { weekday: "long" });
}

export function formatDateLabel(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Resolves a bare weekday name (from OCR, no explicit date) to the nearest upcoming date. */
export function nextWeekdayISO(dayName: string, fromISO: string = todayISO()): string {
  const target = WEEKDAYS.indexOf(dayName.trim().toLowerCase());
  if (target === -1) return fromISO;
  const from = new Date(fromISO + "T00:00:00");
  const diff = (target - from.getDay() + 7) % 7;
  from.setDate(from.getDate() + diff);
  return `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-${String(from.getDate()).padStart(2, "0")}`;
}

export function startOfWeekISO(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  const day = d.getDay(); // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day; // Monday as start
  d.setDate(d.getDate() + diff);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-10-19" → "Mon 19 Oct". Hand-rolled so server and browser always agree. */
export function formatShortDate(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return `${DAY_SHORT[d.getDay()]} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
}

/** "Today" / "Tomorrow" / "Mon 19 Oct" */
export function formatRelativeDate(iso: string, todayIso: string = todayISO()): string {
  const diff = daysBetween(todayIso, iso);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return formatShortDate(iso);
}

/** "16 Oct, 7:42 PM" from a full timestamp, locale-independent. */
export function formatDateTimeShort(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}, ${formatTimeOfDay(d)}`;
}

/** "31 Oct, 2:21 PM" in India time, from any timestamp. Same text on server and browser. */
export function formatISTShort(value: string | Date): string {
  const d = new Date(new Date(value).getTime() + IST_MS);
  const h = d.getUTCHours();
  return `${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]}, ${((h + 11) % 12) + 1}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Lunch at Mesa is 1-2 PM every day: nothing is ever planned or suggested then, whatever a student's own breaks say. */
export const LUNCH_BREAK = { label: "Lunch", start: "13:00", end: "14:00" } as const;
export function withLunch<T extends { label: string; start: string; end: string }>(breaks: T[]): (T | typeof LUNCH_BREAK)[] {
  return [...breaks.filter((b) => !(b.start >= "13:00" && b.end <= "14:00")), LUNCH_BREAK];
}
