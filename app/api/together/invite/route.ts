import { z } from "zod";
import { authed, rateLimit } from "@/lib/http";
import { invite } from "@/lib/together";
import { parseBody } from "@/lib/validate";

const Body = z.object({ handle: z.string().min(6).max(40) });

export const POST = authed(async (req, user) => {
  await rateLimit(`tinvite:${user.id}`, 20, 3600);
  const { handle } = await parseBody(req, Body, 2000);
  return Response.json({ ok: true, ...(await invite(user, handle)) });
});
