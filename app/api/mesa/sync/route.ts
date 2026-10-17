import { requireCurrentUser } from "@/lib/current-user";
import { isMesaConfigured } from "@/lib/mesa";
import { syncMesa } from "@/lib/mesa-sync";
import { IS_DEMO } from "@/lib/db";

export async function POST() {
  const user = await requireCurrentUser();
  // The demo database is throwaway and publicly shareable, so it must never receive real college data.
  if (IS_DEMO) return Response.json({ error: "Mesa sync is switched off in demo mode." }, { status: 503 });
  if (!isMesaConfigured()) return Response.json({ error: "MESA_PAT is not set" }, { status: 503 });
  try {
    return Response.json({ ok: true, ...(await syncMesa(user.id)) });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Sync failed" }, { status: 502 });
  }
}
