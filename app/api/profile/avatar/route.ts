import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { authed, HttpError, readJson } from "@/lib/http";

const MAX_CHARS = 400_000; // ~300 KB of image data; the client downsizes to 256px first

export const POST = authed(async (req, user) => {
  const { dataUrl } = await readJson<{ dataUrl?: string | null }>(req, MAX_CHARS + 2000);
  if (dataUrl !== null && dataUrl !== undefined) {
    if (typeof dataUrl !== "string" || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) throw new HttpError(400, "Please choose a JPG, PNG or WebP image.");
    if (dataUrl.length > MAX_CHARS) throw new HttpError(413, "That image is too large. Try a smaller photo.");
  }
  await db.update(schema.users).set({ avatar: dataUrl ?? null, updatedAt: new Date().toISOString() }).where(eq(schema.users.id, user.id));
  return Response.json({ ok: true });
});
