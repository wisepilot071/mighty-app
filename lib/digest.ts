import { and, eq, ne } from "drizzle-orm";
import { db, schema } from "./db";
import { buildInsights } from "./insights";
import { istDate } from "./mesa-sync";
import { formatHHMMForDisplay, formatMinutes } from "./time";

const hm = formatHHMMForDisplay;

export function getUserId(slug = "sagar") {
  return db.select().from(schema.users).where(eq(schema.users.slug, slug)).get()?.id ?? null;
}

export function todayDigest(userId: string): string {
  const today = istDate(new Date());
  const { gaps } = buildInsights(userId);
  const day = gaps[0];
  const tasks = db
    .select()
    .from(schema.tasks)
    .where(and(eq(schema.tasks.userId, userId), ne(schema.tasks.status, "COMPLETED"), ne(schema.tasks.status, "BLOCKED")))
    .all()
    .filter((t) => t.scheduledDate === today || (t.deadline && t.deadline <= today))
    .sort((a, b) => (a.scheduledStart ?? "99").localeCompare(b.scheduledStart ?? "99"));

  const lines = [`Today, ${day?.weekday ?? ""} ${today}`, ""];
  lines.push(day?.events.length ? "Classes / commitments:" : "No classes or commitments left today.");
  day?.events.forEach((e) => lines.push(`  ${hm(e.start)}–${hm(e.end)}  ${e.title}`));
  lines.push("");
  lines.push(tasks.length ? "To do:" : "Nothing scheduled or due.");
  tasks.slice(0, 8).forEach((t) => lines.push(`  ${t.scheduledStart ? hm(t.scheduledStart) + "  " : ""}[${t.priority}] ${t.title} (${formatMinutes(t.estimatedMinutes)})${t.deadline && t.deadline <= today ? " — due" : ""}`));
  lines.push("");
  lines.push(day && day.freeMinutes > 0 ? `Free today: ${formatMinutes(day.freeMinutes)} (${day.blocks.map((b) => `${hm(b.start)}–${hm(b.end)}`).join(", ")})` : "No realistic free window left today.");
  return lines.join("\n");
}

export function weekDigest(userId: string): string {
  const { gaps, practice } = buildInsights(userId);
  const lines = ["Your week — free time and planned practice", ""];
  for (const d of gaps) {
    const sessions = practice.filter((p) => p.date === d.date);
    lines.push(`${d.weekday.slice(0, 3)} ${d.date.slice(5)}: ${formatMinutes(d.freeMinutes)} free${d.events.length ? ` · busy: ${d.events.map((e) => e.title).join(", ")}` : ""}`);
    sessions.forEach((s) => lines.push(`    ${hm(s.start)} ${s.area} — ${s.skill}`));
  }
  return lines.join("\n");
}

export function lackingDigest(userId: string): string {
  const { lacking } = buildInsights(userId);
  if (!lacking.length) return "Nothing flagged right now. Run /sync if you haven't recently.";
  const lines = ["Where you're falling behind", ""];
  for (const l of lacking.slice(0, 8)) {
    lines.push(`[${l.severity.toUpperCase()}] ${l.area} — ${l.reason}`);
    l.evidence.slice(0, 2).forEach((e) => lines.push(`    • ${e}`));
  }
  return lines.join("\n");
}

export function mentorsDigest(userId: string): string {
  const { mentors } = buildInsights(userId);
  const lines = ["Who to approach (Nexus doesn't expose live mentor availability — message them or ask the program team)", ""];
  mentors.people.forEach((m) => lines.push(`• ${m.who} (${m.course})\n  ${m.why}${m.linkedin ? `\n  ${m.linkedin}` : ""}`));
  if (mentors.events.length) {
    lines.push("", "Mentor events announced:");
    mentors.events.forEach((e) => lines.push(`• ${e.title} (${e.postedAt.slice(0, 10)})`));
  }
  return lines.join("\n");
}

export function gapsDigest(userId: string): string {
  const { gaps, practice } = buildInsights(userId);
  const lines = ["Free windows and what to do in them", ""];
  for (const d of gaps.slice(0, 5)) {
    lines.push(`${d.weekday.slice(0, 3)} ${d.date.slice(5)}: ${d.blocks.map((b) => `${hm(b.start)}–${hm(b.end)}`).join(", ") || "no free window"}`);
    practice.filter((p) => p.date === d.date).forEach((p) => lines.push(`    ${hm(p.start)} (${p.minutes}m) ${p.area}: ${p.activity}`));
  }
  return lines.join("\n");
}
