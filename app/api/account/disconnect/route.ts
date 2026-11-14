import { authed } from "@/lib/http";
import { deleteToken } from "@/lib/nexus-token";

/** Removes the stored Nexus token. The student's planner data stays; syncing stops until they add a token again. */
export const POST = authed(async (_req, user) => {
  await deleteToken(user.id);
  return Response.json({ ok: true });
});
