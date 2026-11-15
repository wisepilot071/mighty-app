import { randomBytes, scrypt, timingSafeEqual } from "crypto";

/**
 * Passwords are never stored. What is kept is an scrypt hash with its own random salt, in the form
 * "scrypt$N$r$p$salt$hash", so the cost can be raised later without breaking old passwords.
 */
const N = 32768;
const R = 8;
const P = 1;
const KEYLEN = 32;

function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(password.normalize("NFKC"), salt, KEYLEN, { N: n, r, p, maxmem: 128 * n * r * 2 }, (err, key) => (err ? reject(err) : resolve(key))));
}

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

export function passwordProblem(password: unknown): string | null {
  if (typeof password !== "string" || password.length < PASSWORD_MIN) return `Choose a password of at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return "That password is too long.";
  if (/^(.)\1+$/.test(password) || /^(12345678|password|qwertyui)/i.test(password)) return "That password is too easy to guess. Pick another.";
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

/** A real hash of a throwaway password, checked when the ID is unknown so a wrong ID takes as long as a wrong password. */
let dummy: Promise<string> | null = null;

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const real = typeof stored === "string" && stored.startsWith("scrypt$");
  const target = real ? stored : await (dummy ??= hashPassword(randomBytes(12).toString("hex")));
  const [, n, r, p, salt, hash] = target.split("$");
  try {
    const want = Buffer.from(hash, "base64url");
    const got = await derive(String(password).slice(0, PASSWORD_MAX), Buffer.from(salt, "base64url"), Number(n), Number(r), Number(p));
    return timingSafeEqual(got, want) && real;
  } catch {
    return false;
  }
}

/** The ID a student types: their Mesa email or their enrolment number. Compared without regard to case or spaces. */
export const normaliseId = (s: unknown) => (typeof s === "string" ? s.trim().toLowerCase().replace(/\s+/g, "") : "");
