import { or, sql } from "drizzle-orm";
import { createSession } from "@/lib/auth";
import { sha256 } from "@/lib/crypto";
import { db, dbReady, schema } from "@/lib/db";
import { clientIp, HttpError, open, rateLimit, readJson } from "@/lib/http";
import { normaliseId, verifyPassword } from "@/lib/password";

/**
 * Coming back: student ID (Mesa email or enrolment number) and the password chosen the first time. The Nexus MCP
 * token is not asked for again; the saved one keeps being used. A wrong ID and a wrong password get the same answer.
 */
export const POST = open(async (req) => {
  await dbReady();
  await rateLimit(`pwlogin:ip:${sha256(clientIp(req)).slice(0, 16)}`, 20, 600);
  const body = await readJson<{ id?: unknown; password?: unknown }>(req, 2000);
  const id = normaliseId(body.id);
  const password = typeof body.password === "string" ? body.password : "";
  if (id.length < 3 || id.length > 120 || !password) throw new HttpError(400, "Enter your student ID and your password.");
  // slows guessing against one account, whichever computer the guesses come from
  await rateLimit(`pwlogin:id:${sha256(id).slice(0, 16)}`, 8, 600);

  const [user] = await db
    .select()
    .from(schema.users)
    .where(or(sql`lower(${schema.users.nexusEmail}) = ${id}`, sql`lower(${schema.users.nexusEnrollmentNo}) = ${id}`))
    .limit(1);
  const ok = await verifyPassword(password, user?.passwordHash);
  if (!user || !ok) throw new HttpError(401, "That student ID or password isn't right. If this is your first time, or you forgot your password, use First time with your Nexus MCP token.");

  await createSession(user.id);
  return Response.json({ ok: true, next: user.onboardingComplete ? "/" : "/onboarding", name: user.name });
});
