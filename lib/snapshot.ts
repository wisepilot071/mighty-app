import { cache } from "react";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import type { MesaSnapshot } from "./mesa";

/** The last Nexus snapshot for one student. Always keyed by that student's id. */
// Read once per page: several parts of a page need the same snapshot, and it is a large row.
export const getSnapshot = cache(async (userId: string): Promise<MesaSnapshot | null> => {
  const [row] = await db.select().from(schema.nexusSnapshots).where(eq(schema.nexusSnapshots.userId, userId)).limit(1);
  return (row?.data as MesaSnapshot | undefined) ?? null;
});

export async function setSnapshot(userId: string, snapshot: MesaSnapshot) {
  await db
    .insert(schema.nexusSnapshots)
    .values({ userId, data: snapshot, syncedAt: snapshot.syncedAt })
    .onConflictDoUpdate({ target: schema.nexusSnapshots.userId, set: { data: snapshot, syncedAt: snapshot.syncedAt } });
}
