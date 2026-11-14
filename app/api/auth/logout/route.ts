import { destroySession } from "@/lib/auth";
import { open } from "@/lib/http";

export const POST = open(async () => {
  await destroySession();
  return Response.json({ ok: true });
});
