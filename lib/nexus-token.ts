import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import { seal, unseal } from "./crypto";
import { HttpError } from "./http";

/** Stores (or replaces) a student's Nexus token, encrypted. */
export async function saveToken(userId: string, token: string) {
  const s = seal(token);
  const row = { tokenEnc: s.enc, iv: s.iv, tag: s.tag, lastOkAt: new Date().toISOString(), lastError: null };
  await db
    .insert(schema.nexusCredentials)
    .values({ userId, ...row })
    .onConflictDoUpdate({ target: schema.nexusCredentials.userId, set: row });
}

/** The student's own Nexus token. Only ever called with the signed-in student's id. */
export async function getUserToken(userId: string): Promise<string> {
  const [row] = await db.select().from(schema.nexusCredentials).where(eq(schema.nexusCredentials.userId, userId)).limit(1);
  if (!row) throw new HttpError(409, "Nexus isn't connected. Add your Nexus MCP token in Settings.");
  try {
    return unseal({ enc: row.tokenEnc, iv: row.iv, tag: row.tag });
  } catch {
    throw new HttpError(409, "Your saved Nexus MCP token can't be read. Please add it again in Settings.");
  }
}

export async function hasToken(userId: string): Promise<boolean> {
  const [row] = await db.select({ u: schema.nexusCredentials.userId }).from(schema.nexusCredentials).where(eq(schema.nexusCredentials.userId, userId)).limit(1);
  return !!row;
}

export async function markTokenResult(userId: string, error: string | null) {
  await db
    .update(schema.nexusCredentials)
    .set(error ? { lastError: error } : { lastError: null, lastOkAt: new Date().toISOString() })
    .where(eq(schema.nexusCredentials.userId, userId));
}

export async function deleteToken(userId: string) {
  await db.delete(schema.nexusCredentials).where(eq(schema.nexusCredentials.userId, userId));
}
