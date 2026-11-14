import { eq } from "drizzle-orm";
import { createSession } from "@/lib/auth";
import { randomToken, sha256 } from "@/lib/crypto";
import { db, dbReady, schema } from "@/lib/db";
import { clientIp, HttpError, open, rateLimit, readJson } from "@/lib/http";
import { mesaCall, NexusAuthError, TOKEN_SHAPE, type MesaMe } from "@/lib/mesa";
import { saveToken } from "@/lib/nexus-token";

/**
 * Sign in by pasting a Nexus MCP token. Nexus itself tells us who the token belongs to (get_me), so a profile can only
 * be opened by someone holding a working token for that exact account. The token is stored encrypted, never logged.
 */
export const POST = open(async (req) => {
  await dbReady();
  await rateLimit(`login:ip:${sha256(clientIp(req)).slice(0, 16)}`, 12, 900);

  const body = await readJson<{ token?: unknown }>(req, 4000);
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

  const facts = { name: me.name, nexusEmail: me.email ?? null, program: me.program ?? null, batch: me.batch ?? null, updatedAt: new Date().toISOString() };
  await db
    .insert(schema.users)
    .values({ slug: `s-${randomToken(9)}`, nexusEnrollmentNo: me.enrollmentNo, ...facts })
    .onConflictDoNothing({ target: schema.users.nexusEnrollmentNo });
  const [user] = await db.update(schema.users).set(facts).where(eq(schema.users.nexusEnrollmentNo, me.enrollmentNo)).returning();

  await saveToken(user.id, token);
  await createSession(user.id);
  return Response.json({ ok: true, next: user.onboardingComplete ? "/" : "/onboarding", name: user.name });
});
