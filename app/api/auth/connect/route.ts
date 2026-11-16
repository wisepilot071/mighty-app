import { eq } from "drizzle-orm";
import { createSession } from "@/lib/auth";
import { randomToken, sha256 } from "@/lib/crypto";
import { db, dbReady, schema } from "@/lib/db";
import { clientIp, HttpError, open, rateLimit, readJson } from "@/lib/http";
import { mesaCall, NexusAuthError, TOKEN_SHAPE, type MesaMe } from "@/lib/mesa";
import { saveToken } from "@/lib/nexus-token";
import { issueRecoveryCode } from "@/lib/recovery";
import { hashPassword, normaliseId, passwordProblem } from "@/lib/password";

/**
 * First time (or a forgotten password): student ID, a new password and the Nexus MCP token. Nexus itself tells us
 * who the token belongs to (get_me), and the ID typed must be that same student, so nobody can claim someone else's
 * ID. The token is stored encrypted and never asked for again; from then on the ID and password are enough.
 */
export const POST = open(async (req) => {
  await dbReady();
  await rateLimit(`login:ip:${sha256(clientIp(req)).slice(0, 16)}`, 12, 900);

  const body = await readJson<{ token?: unknown; id?: unknown; password?: unknown }>(req, 4000);
  const typedId = normaliseId(body.id);
  const problem = passwordProblem(body.password);
  if (problem) throw new HttpError(400, problem);
  if (typedId.length < 3) throw new HttpError(400, "Enter your student ID: your Mesa email or your enrolment number.");
  // tolerate a pasted "Bearer " prefix, but not a link or a sentence
  const token = (typeof body.token === "string" ? body.token.trim() : "").replace(/^Bearer\s+/i, "");
  if (token.includes("://")) throw new HttpError(400, "That looks like a link. Paste the token from the Nexus MCP card, not its address.");
  if (!TOKEN_SHAPE.test(token)) throw new HttpError(400, "That doesn't look like a Nexus MCP token. Copy the whole token from the Nexus MCP card, with no spaces.");
  await rateLimit(`login:tok:${sha256(token).slice(0, 16)}`, 6, 900);

  let me: MesaMe;
  try {
    me = await mesaCall<MesaMe>(token, "get_me");
  } catch (err) {
    if (err instanceof NexusAuthError) throw new HttpError(401, "Nexus didn't accept that token. Check you copied all of it, or copy it again from the Nexus MCP card in Nexus.");
    throw new HttpError(502, "Couldn't reach Nexus just now. Try again in a minute.");
  }
  if (!me?.enrollmentNo || !me?.name) throw new HttpError(502, "Nexus didn't return your profile. Try again in a minute.");

  const mine = [me.email, me.enrollmentNo].map(normaliseId).filter(Boolean);
  if (!mine.includes(typedId)) throw new HttpError(400, "That token belongs to a different student ID. Use your own Mesa email or enrolment number with your own token.");

  const passwordHash = await hashPassword(body.password as string);
  const facts = { name: me.name, nexusEmail: me.email ?? null, program: me.program ?? null, batch: me.batch ?? null, updatedAt: new Date().toISOString() };
  await db
    .insert(schema.users)
    .values({ slug: `s-${randomToken(9)}`, nexusEnrollmentNo: me.enrollmentNo, ...facts })
    .onConflictDoNothing({ target: schema.users.nexusEnrollmentNo });
  const [user] = await db.update(schema.users).set({ ...facts, passwordHash }).where(eq(schema.users.nexusEnrollmentNo, me.enrollmentNo)).returning();

  // a new password signs out every other device: whoever set it is the one holding the token
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
  await saveToken(user.id, token);
  // a backup code so a forgotten password never needs the token again
  const recoveryCode = await issueRecoveryCode(user.id);
  await createSession(user.id);
  return Response.json({ ok: true, next: user.onboardingComplete ? "/" : "/onboarding", name: user.name, recoveryCode });
});
