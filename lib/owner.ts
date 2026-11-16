import type { User } from "./auth";

/**
 * The app owner, by Nexus enrolment number. Set OWNER_ENROLLMENT_NOS in the Vercel project (comma-separated).
 * With nothing set, nobody is the owner, so the owner pages stay shut.
 */
export function isOwner(user: User | null): boolean {
  if (!user?.nexusEnrollmentNo) return false;
  const owners = (process.env.OWNER_ENROLLMENT_NOS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return owners.includes(user.nexusEnrollmentNo.toLowerCase());
}
