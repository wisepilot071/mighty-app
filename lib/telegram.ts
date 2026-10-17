const API = () => `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;

export function allowedChatIds(): number[] {
  return (process.env.ALLOWED_CHAT_IDS ?? "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter(Boolean);
}

export async function tgSend(chatId: number, text: string) {
  // Plain text on purpose: course/announcement titles are untrusted and must not be parsed as markup.
  const res = await fetch(`${API()}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true }),
  });
  if (!res.ok) throw new Error(`Telegram sendMessage ${res.status}: ${await res.text()}`);
}

export async function tgGetUpdates(offset: number, timeoutSec = 25) {
  const res = await fetch(`${API()}/getUpdates?offset=${offset}&timeout=${timeoutSec}`);
  const json = await res.json();
  return (json.result ?? []) as { update_id: number; message?: { chat: { id: number }; text?: string } }[];
}

export async function tgSetCommands() {
  await fetch(`${API()}/setMyCommands`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      commands: [
        { command: "today", description: "Today's classes, deadlines and plan" },
        { command: "week", description: "This week's free gaps" },
        { command: "gaps", description: "Free windows + practice slots" },
        { command: "lacking", description: "Where you're falling behind" },
        { command: "mentors", description: "Who to approach for help" },
        { command: "sync", description: "Refresh from Mesa now" },
        { command: "help", description: "List commands" },
      ],
    }),
  });
}
