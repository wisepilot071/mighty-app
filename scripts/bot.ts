import { allowedChatIds, tgGetUpdates, tgSend, tgSetCommands } from "../lib/telegram";
import { claimAlert, kvGet, kvSet } from "../lib/kv";
import { syncMesa, istNow } from "../lib/mesa-sync";
import { isMesaConfigured, type MesaSnapshot } from "../lib/mesa";
import { gapsDigest, getUserId, lackingDigest, mentorsDigest, todayDigest, weekDigest } from "../lib/digest";
import { findLacking } from "../lib/insights";
import { db, schema } from "../lib/db";
import { and, eq } from "drizzle-orm";

const chats = allowedChatIds();
if (!process.env.TELEGRAM_BOT_TOKEN || chats.length === 0) {
  console.error("Set TELEGRAM_BOT_TOKEN and ALLOWED_CHAT_IDS in .env");
  process.exit(1);
}
const userId = getUserId("sagar");
if (!userId) throw new Error("User 'sagar' not found — run onboarding first");

const notify = async (text: string) => {
  for (const c of chats) await tgSend(c, text).catch((e) => console.error("send failed", e.message));
};

async function runSync(): Promise<string> {
  if (!isMesaConfigured()) return "MESA_PAT is not set.";
  const r = await syncMesa(userId!);
  kvSet("last_sync_ms", Date.now());
  return `Synced from Mesa: ${r.eventsAdded} upcoming events, ${r.tasksAdded} new tasks, ${r.tasksClosed} closed, ${r.unsubmitted} unsubmitted.`;
}

const HELP = "Commands:\n/today — classes, deadlines, free time\n/week — free gaps + practice plan\n/gaps — free windows and what to do in them\n/lacking — where you're behind\n/mentors — who to approach\n/sync — refresh from Mesa";

async function handle(chatId: number, text: string) {
  const cmd = text.trim().split(/[\s@]/)[0].toLowerCase();
  try {
    switch (cmd) {
      case "/start":
      case "/help": return tgSend(chatId, `Hi Sagar — I'm your Mesa study alert bot.\n\n${HELP}`);
      case "/today": return tgSend(chatId, todayDigest(userId!));
      case "/week": return tgSend(chatId, weekDigest(userId!));
      case "/gaps": return tgSend(chatId, gapsDigest(userId!));
      case "/lacking": return tgSend(chatId, lackingDigest(userId!));
      case "/mentors": return tgSend(chatId, mentorsDigest(userId!));
      case "/sync": return tgSend(chatId, await runSync());
      default: return tgSend(chatId, "I don't know that one.\n\n" + HELP);
    }
  } catch (e) {
    await tgSend(chatId, `Something went wrong: ${e instanceof Error ? e.message : e}`);
  }
}

async function tick() {
  const now = istNow(); // IST "YYYY-MM-DDTHH:mm"
  const date = now.slice(0, 10);
  const time = now.slice(11, 16);
  const dow = new Date(date + "T00:00:00Z").getUTCDay();

  // Refresh from Mesa every 3 hours so alerts use current data.
  const last = kvGet<number>("last_sync_ms") ?? 0;
  if (isMesaConfigured() && Date.now() - last > 3 * 3600e3) {
    try {
      await syncMesa(userId!);
      kvSet("last_sync_ms", Date.now());
      const snap = kvGet<MesaSnapshot>("mesa_snapshot");
      for (const a of snap?.announcements ?? []) {
        if (Date.now() - new Date(a.postedAt).getTime() < 24 * 3600e3 && claimAlert(`ann:${a.id}`)) await notify(`New announcement: ${a.title}`);
      }
    } catch (e) { console.error("sync failed", e instanceof Error ? e.message : e); }
  }

  if (time >= "08:00" && time < "08:15" && claimAlert(`brief:${date}`)) await notify(todayDigest(userId!));

  if (dow === 0 && time >= "18:00" && time < "18:15" && claimAlert(`weekly:${date}`)) {
    await notify(`Weekly review\n\n${lackingDigest(userId!)}\n\n${weekDigest(userId!)}`);
  }

  // Class/event starting in ~30 minutes.
  const nowMin = Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const events = db.select().from(schema.calendarEvents).where(and(eq(schema.calendarEvents.userId, userId!), eq(schema.calendarEvents.date, date), eq(schema.calendarEvents.confirmed, true))).all();
  for (const e of events) {
    const start = Number(e.startTime.slice(0, 2)) * 60 + Number(e.startTime.slice(3));
    if (start - nowMin > 0 && start - nowMin <= 30 && claimAlert(`event:${e.id}`)) await notify(`Starting at ${e.startTime}: ${e.title}${e.location ? ` — ${e.location}` : ""}`);
  }

  // Deadlines: 24h and 3h warnings for anything Nexus says is still unsubmitted.
  const snap = kvGet<MesaSnapshot>("mesa_snapshot");
  for (const u of snap?.unsubmitted ?? []) {
    if (!u.dueAt) continue;
    const hrs = (new Date(u.dueAt).getTime() - Date.now()) / 3600e3;
    if (hrs > 0 && hrs <= 3 && claimAlert(`due3:${u.title}:${u.dueAt}`)) await notify(`DUE IN ${Math.max(1, Math.round(hrs * 60))} MIN: ${u.title}${u.course ? ` (${u.course})` : ""} — not submitted yet.`);
    else if (hrs > 3 && hrs <= 24 && claimAlert(`due24:${u.title}:${u.dueAt}`)) await notify(`Due within 24h: ${u.title}${u.course ? ` (${u.course})` : ""} — not submitted yet.`);
  }

  // Mid-day nudge if something critical is open.
  if (time >= "12:00" && time < "12:15" && claimAlert(`critical:${date}`)) {
    const crit = findLacking().filter((l) => l.severity === "critical" && l.reason.startsWith("Not submitted"));
    if (crit.length) await notify(`Heads up:\n${crit.map((c) => `• ${c.reason}`).join("\n")}`);
  }
}

async function main() {
  await tgSetCommands();
  console.log(`Bot running for chat(s) ${chats.join(", ")}`);
  await notify("Mesa study bot is online. Send /help for commands.");
  setInterval(() => tick().catch((e) => console.error("tick failed", e)), 60_000);
  tick().catch((e) => console.error("tick failed", e));

  let offset = 0;
  for (;;) {
    try {
      const updates = await tgGetUpdates(offset);
      for (const u of updates) {
        offset = u.update_id + 1;
        const m = u.message;
        if (!m?.text) continue;
        if (!chats.includes(m.chat.id)) { console.warn("ignored message from chat", m.chat.id); continue; }
        await handle(m.chat.id, m.text);
      }
    } catch (e) {
      console.error("poll error", e instanceof Error ? e.message : e);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

main();
