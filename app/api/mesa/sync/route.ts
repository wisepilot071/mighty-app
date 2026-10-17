import { requireCurrentUser } from "@/lib/current-user";
import { isMesaConfigured } from "@/lib/mesa";
import { syncMesa } from "@/lib/mesa-sync";

export async function POST() {
  const user = await requireCurrentUser();
  if (!isMesaConfigured()) return Response.json({ error: "MESA_PAT is not set" }, { status: 503 });
  try {
    return Response.json({ ok: true, ...(await syncMesa(user.id)) });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Sync failed" }, { status: 502 });
  }
}
