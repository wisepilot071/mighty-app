import { eq, or, sql } from "drizzle-orm";
import { createSession } from "@/lib/auth";
import { sha256 } from "@/lib/crypto";
import { db, dbReady, schema } from "@/lib/db";
import { clientIp, HttpError, open, rateLimit, readJson } from "@/lib/http";
import { hashPassword, normaliseId, passwordProblem } from "@/lib/password";
import { checkRecoveryCode, issueRecoveryCode } from "@/lib/recovery";

/**
 * Forgot password, the easy way: student ID + recovery code + a new password. No Nexus token needed.
 * A wrong ID and a wrong code get the same answer. The code works once: a fresh one is returned to show the student.
 */
export const POST = open(async (req) => {
  await dbReady();
  await rateLimit(`recover:ip:${sha256(clientIp(req)).slice(0, 16)}`, 15, 900);
  const body = await readJson<{ id?: unknown; code?: unknown; password?: unknown }>(req, 2000);
  const id = normaliseId(body.id);
  if (id.length < 3 || id.length > 120) throw new HttpError(400, "Enter your student ID: your Mesa email or your enrolment number.");
  const problem = passwordProblem(body.password);
  if (problem) throw new HttpError(400, problem);
  await rateLimit(`recover:id:${sha256(id).slice(0, 16)}`, 6, 900);

  const [user] = await db
    .select()
    .from(schema.users)
    .where(or(sql`lower(${schema.users.nexusEmail}) = ${id}`, sql`lower(${schema.users.nexusEnrollmentNo}) = ${id}`))
    .limit(1);
  const ok = await checkRecoveryCode(body.code, user?.recoveryHash);
  if (!user || !ok) throw new HttpError(401, "That student ID and recovery code don't match. Check the code you saved, or use your Nexus MCP token instead.");

  const passwordHash = await hashPassword(body.password as string);
  await db.update(schema.users).set({ passwordHash, updatedAt: new Date().toISOString() }).where(eq(schema.users.id, user.id));
  // a new password signs out every other device
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
  const recoveryCode = await issueRecoveryCode(user.id);
  await createSession(user.id);
  return Response.json({ ok: true, next: user.onboardingComplete ? "/" : "/onboarding", name: user.name, recoveryCode });
});
