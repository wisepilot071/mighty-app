import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { USER_COOKIE } from "@/lib/current-user";

export async function POST(request: Request) {
  const { slug } = await request.json();
  const user = await db.select().from(schema.users).where(eq(schema.users.slug, slug)).get();
  if (!user) {
    return Response.json({ error: "Unknown user" }, { status: 404 });
  }
  const store = await cookies();
  store.set(USER_COOKIE, slug, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  return Response.json({ ok: true, user });
}
