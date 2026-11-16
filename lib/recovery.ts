import { randomInt } from "crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import { hashPassword, verifyPassword } from "./password";

/**
 * Recovery codes: a forgotten password should never need the Nexus token again. A student gets one code (shown once,
 * like a backup code) when they set a password, and can make a new one in Settings. Only its scrypt hash is stored,
 * and a code works once: using it to reset the password issues a fresh one.
 */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
const GROUPS = 4;
const GROUP_LEN = 4;

export const normaliseCode = (s: unknown) => (typeof s === "string" ? s.toUpperCase().replace(/[^A-Z0-9]/g, "") : "");

function makeCode(): string {
  const groups = Array.from({ length: GROUPS }, () => Array.from({ length: GROUP_LEN }, () => ALPHABET[randomInt(ALPHABET.length)]).join(""));
  return groups.join("-");
}

/** Makes a new code for this student, saves its hash (replacing any old one) and returns the code to show once. */
export async function issueRecoveryCode(userId: string): Promise<string> {
  const code = makeCode();
  const recoveryHash = await hashPassword(normaliseCode(code));
  await db.update(schema.users).set({ recoveryHash, updatedAt: new Date().toISOString() }).where(eq(schema.users.id, userId));
  return code;
}

/** Same timing whether or not the student has a code, so a guess learns nothing. */
export async function checkRecoveryCode(code: unknown, stored: string | null | undefined): Promise<boolean> {
  const n = normaliseCode(code);
  if (n.length !== GROUPS * GROUP_LEN) {
    await verifyPassword("x", null);
    return false;
  }
  return verifyPassword(n, stored);
}
