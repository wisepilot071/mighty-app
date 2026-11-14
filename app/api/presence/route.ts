import { authed } from "@/lib/http";
import { touchPresence } from "@/lib/together";

/** "I'm here": a light heartbeat from the open app, so classmates can see who is online. */
export const POST = authed(async (_req, user) => {
  await touchPresence(user.id);
  return Response.json({ ok: true });
});
