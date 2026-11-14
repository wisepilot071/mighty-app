import { z } from "zod";
import { authed, rateLimit } from "@/lib/http";
import { FOCUS_CHOICES, startSession } from "@/lib/together";
import { id, parseBody } from "@/lib/validate";

const Body = z.object({ linkId: id, focusMinutes: z.number().int().refine((n) => (FOCUS_CHOICES as readonly number[]).includes(n), "choose 15, 25, 45 or 60") });

/** Start a shared focus timer with a study buddy. */
export const POST = authed(async (req, user) => {
  await rateLimit(`tsession:${user.id}`, 30, 3600);
  const { linkId, focusMinutes } = await parseBody(req, Body, 2000);
  return Response.json({ ok: true, sessionId: await startSession(user, linkId, focusMinutes) });
});
