import { getSubjects } from "@/lib/data";
import { authed, rateLimit } from "@/lib/http";
import { syncNexus } from "@/lib/nexus-sync";

/** Refreshes the signed-in student's own planner from their own Nexus account. */
export const POST = authed(async (_req, user) => {
  await rateLimit(`sync:${user.id}`, 12, 3600);
  const result = await syncNexus(user.id);
  const subjects = (await getSubjects(user.id)).map((s) => ({ id: s.id, name: s.name, color: s.color, icon: s.icon, priority: s.priority }));
  return Response.json({ ok: true, ...result, subjects });
});
