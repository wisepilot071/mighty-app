import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { USER_COOKIE } from "@/lib/current-user";

export async function POST(request: Request) {
  const body = await request.json();
  const { slug, dailyEndTime, earliestStudyStart, protectedBreaks, weeklyTargetMinutes } = body;

  const user = await db.select().from(schema.users).where(eq(schema.users.slug, slug)).get();
  if (!user) {
    return Response.json({ error: "Unknown user" }, { status: 404 });
  }

  await db
    .update(schema.users)
    .set({
      dailyEndTime: dailyEndTime ?? user.dailyEndTime,
      earliestStudyStart: earliestStudyStart ?? user.earliestStudyStart,
      protectedBreaks: protectedBreaks ?? user.protectedBreaks,
      weeklyTargetMinutes: weeklyTargetMinutes ?? user.weeklyTargetMinutes,
      onboardingComplete: true,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(schema.users.id, user.id));

  const store = await cookies();
  store.set(USER_COOKIE, slug, { path: "/", maxAge: 60 * 60 * 24 * 365 });

  return Response.json({ ok: true });
}
