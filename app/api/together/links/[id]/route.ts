import { z } from "zod";
import { authed } from "@/lib/http";
import { removeLink, respond } from "@/lib/together";
import { parseBody, pathId } from "@/lib/validate";

const Body = z.object({ action: z.enum(["accept", "decline"]) });

/** Answer an invite that was sent to you. */
export const POST = authed<{ id: string }>(async (req, user, { params }) => {
  const { action } = await parseBody(req, Body, 2000);
  await respond(user, pathId(params.id), action);
  return Response.json({ ok: true });
});

/** Cancel an invite you sent, or stop being study buddies. */
export const DELETE = authed<{ id: string }>(async (_req, user, { params }) => {
  await removeLink(user, pathId(params.id));
  return Response.json({ ok: true });
});
