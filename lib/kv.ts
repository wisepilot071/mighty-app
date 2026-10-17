import { eq } from "drizzle-orm";
import { db, schema } from "./db";

export function kvGet<T = unknown>(key: string): T | null {
  const row = db.select().from(schema.kv).where(eq(schema.kv.key, key)).get();
  return row ? (JSON.parse(row.value) as T) : null;
}

export function kvSet(key: string, value: unknown) {
  const v = JSON.stringify(value);
  db.insert(schema.kv)
    .values({ key, value: v })
    .onConflictDoUpdate({ target: schema.kv.key, set: { value: v, updatedAt: new Date().toISOString() } })
    .run();
}

/** Returns true the first time a key is seen — used to de-duplicate alerts. */
export function claimAlert(key: string): boolean {
  const res = db.insert(schema.alertsSent).values({ key }).onConflictDoNothing().run();
  return res.changes > 0;
}
