import { cookies } from "next/headers";
import { eq, ne } from "drizzle-orm";
import { db, schema } from "./db";

export const USER_COOKIE = "duo_user";

export async function getCurrentUserSlug(): Promise<string | null> {
  const store = await cookies();
  return store.get(USER_COOKIE)?.value ?? null;
}

export async function getCurrentUser() {
  const slug = await getCurrentUserSlug();
  if (!slug) return null;
  const user = await db.select().from(schema.users).where(eq(schema.users.slug, slug)).get();
  return user ?? null;
}

export async function requireCurrentUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("No current user selected");
  }
  return user;
}

export async function getOtherUser(currentUserId: string) {
  const user = await db.select().from(schema.users).where(ne(schema.users.id, currentUserId)).get();
  return user ?? null;
}

export async function getAllUsers() {
  return db.select().from(schema.users).orderBy(schema.users.slug);
}
