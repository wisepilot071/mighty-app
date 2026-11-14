import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { and, eq, gt, lt } from "drizzle-orm";
import { db, dbReady, schema } from "./db";
import { randomToken, sha256 } from "./crypto";

/**
 * Sessions. The browser holds a random 256-bit value in an HttpOnly cookie; the database holds only its SHA-256.
 * There is no way to name a profile from the request: the student is whoever the session row says.
 */
const PROD = process.env.NODE_ENV === "production";
const COOKIE = PROD ? "__Host-mighty_session" : "mighty_session";
const TTL_DAYS = 30;

export type User = typeof schema.users.$inferSelect;

export async function createSession(userId: string) {
  await dbReady();
  const token = randomToken(32);
  const expires = new Date(Date.now() + TTL_DAYS * 86400e3);
  await db.insert(schema.sessions).values({ id: sha256(token), userId, expiresAt: expires.toISOString() });
  // opportunistic cleanup so the table does not grow forever
  await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, new Date().toISOString()));
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: PROD, sameSite: "lax", path: "/", expires });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.id, sha256(token)));
  store.delete(COOKIE);
}

/** The signed-in student, or null. Cached for the duration of one request. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  await dbReady();
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || token.length < 40 || token.length > 100) return null;
  const [row] = await db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, sha256(token)), gt(schema.sessions.expiresAt, new Date().toISOString())))
    .limit(1);
  return row?.user ?? null;
});

/** For pages and layouts: send signed-out visitors to the login page. */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
