import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { authed } from "@/lib/http";

/** The signed-in student has looked at their notifications. Only their own row changes. */
export const POST = authed(async (_req, user) => {
  await db.update(schema.users).set({ notificationsSeenAt: new Date().toISOString() }).where(eq(schema.users.id, user.id));
  return Response.json({ ok: true });
});
