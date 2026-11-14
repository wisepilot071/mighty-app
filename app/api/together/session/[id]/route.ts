import { z } from "zod";
import { authed } from "@/lib/http";
import { sessionAction } from "@/lib/together";
import { parseBody, pathId } from "@/lib/validate";

const Body = z.object({ action: z.enum(["join", "end"]) });

/** Join or end a shared session you are part of. */
export const POST = authed<{ id: string }>(async (req, user, { params }) => {
  const { action } = await parseBody(req, Body, 2000);
  await sessionAction(user, pathId(params.id), action);
  return Response.json({ ok: true });
});
