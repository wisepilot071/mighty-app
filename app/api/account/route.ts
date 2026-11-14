import { eq } from "drizzle-orm";
import { destroySession } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { authed, HttpError, readJson } from "@/lib/http";

/** Deletes the student and, through ON DELETE CASCADE, everything of theirs: token, sessions, subjects, tasks, calendar. */
export const DELETE = authed(async (req, user) => {
  const body = await readJson<{ confirm?: unknown }>(req, 1000);
  if (body.confirm !== "DELETE") throw new HttpError(400, 'Type DELETE to confirm.');
  await destroySession();
  await db.delete(schema.users).where(eq(schema.users.id, user.id));
  return Response.json({ ok: true });
});
