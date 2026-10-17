import { eq } from "drizzle-orm";
import { requireCurrentUser } from "@/lib/current-user";
import { db, schema } from "@/lib/db";

const MAX_CHARS = 400_000; // ~300 KB of image data; the client downsizes to 256px first

export async function POST(request: Request) {
  const user = await requireCurrentUser();
  const { dataUrl } = (await request.json()) as { dataUrl: string | null };

  if (dataUrl !== null) {
    if (typeof dataUrl !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(dataUrl)) {
      return Response.json({ error: "Please choose a JPG, PNG or WebP image." }, { status: 400 });
    }
    if (dataUrl.length > MAX_CHARS) {
      return Response.json({ error: "That image is too large. Try a smaller photo." }, { status: 413 });
    }
  }

  await db.update(schema.users).set({ avatar: dataUrl, updatedAt: new Date().toISOString() }).where(eq(schema.users.id, user.id));
  return Response.json({ ok: true });
}
