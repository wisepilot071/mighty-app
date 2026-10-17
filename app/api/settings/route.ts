import { eq } from "drizzle-orm";
import { requireCurrentUser } from "@/lib/current-user";
import { db, schema } from "@/lib/db";

const ALLOWED = [
  "earliestStudyStart",
  "dailyEndTime",
  "protectedBreaks",
  "bufferPercent",
  "minBlockMinutes",
  "maxBlockMinutes",
  "maxDailySubjects",
  "weeklyTargetMinutes",
  "energyToday",
] as const;

export async function GET() {
  const user = await requireCurrentUser();
  return Response.json({ user });
}

export async function PATCH(request: Request) {
  const user = await requireCurrentUser();
  const body = await request.json();
  const patch: Record<string, unknown> = {};
  for (const key of ALLOWED) {
    if (key in body) patch[key] = body[key];
  }
  patch.updatedAt = new Date().toISOString();
  const [updated] = await db.update(schema.users).set(patch).where(eq(schema.users.id, user.id)).returning();
  return Response.json({ user: updated });
}
