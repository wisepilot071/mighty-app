import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import path from "path";
import * as schema from "./schema";
import { MIGRATIONS } from "./ddl";

/**
 * One Postgres database for every student.
 *  - With DATABASE_URL set (production, Neon) it uses a pooled node-postgres connection.
 *  - Without it (local development) it uses PGlite, a real Postgres running in-process and stored in data/pglite.
 *
 * Nothing connects until the first query, and the schema is applied once per server instance by dbReady().
 * Every query that touches student data must be scoped by the signed-in student's id (see lib/access.ts).
 */
export type Db = NodePgDatabase<typeof schema>;

interface Instance {
  db: Db;
  exec: (sql: string) => Promise<void>;
  /** Runs fn while holding a database-wide lock, so two cold starts never migrate at once. */
  locked: (fn: () => Promise<void>) => Promise<void>;
  close: () => Promise<void>;
}

const g = globalThis as unknown as { __mightyDb?: Instance; __mightyReady?: Promise<void> };

function create(): Instance {
  const url = process.env.DATABASE_URL;
  if (url) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Pool } = require("pg") as typeof import("pg");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { drizzle } = require("drizzle-orm/node-postgres") as typeof import("drizzle-orm/node-postgres");
    const pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    return {
      db: drizzle(pool, { schema }),
      exec: async (sql) => void (await pool.query(sql)),
      close: () => pool.end(),
      locked: async (fn) => {
        const client = await pool.connect();
        try {
          await client.query("select pg_advisory_lock(727001)");
          await fn();
        } finally {
          await client.query("select pg_advisory_unlock(727001)").catch(() => {});
          client.release();
        }
      },
    };
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite") as typeof import("@electric-sql/pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/pglite") as typeof import("drizzle-orm/pglite");
  const client = new PGlite(process.env.PGLITE_DIR || path.join(process.cwd(), "data", "pglite"));
  return {
    db: drizzle(client, { schema }) as unknown as Db,
    exec: async (sql) => void (await client.exec(sql)),
    locked: (fn) => fn(),
    close: () => client.close(),
  };
}

const instance = (): Instance => (g.__mightyDb ??= create());

/** The database handle. It connects on first use. */
export const db: Db = new Proxy({} as Db, {
  get: (_t, prop) => {
    const target = instance().db as unknown as Record<string | symbol, unknown>;
    const v = target[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
  },
});

async function migrate() {
  const { exec, locked } = instance();
  await locked(async () => {
    await exec("create table if not exists app_migrations (version integer primary key, applied_at text not null)");
    const { db: handle } = instance();
    const rows = (await handle.execute("select version from app_migrations")) as unknown as { rows?: { version: number }[] } | { version: number }[];
    const list = Array.isArray(rows) ? rows : rows.rows ?? [];
    const done = new Set(list.map((r) => Number(r.version)));
    for (let i = 0; i < MIGRATIONS.length; i++) {
      if (done.has(i + 1)) continue;
      await exec(`begin;\n${MIGRATIONS[i].map((s) => `${s};`).join("\n")}\ninsert into app_migrations (version, applied_at) values (${i + 1}, now()::text);\ncommit;`);
    }
  });
}

/** Resolves once the schema is in place. Auth helpers await it, so every request does. */
export function dbReady(): Promise<void> {
  return (g.__mightyReady ??= migrate().catch((err) => {
    g.__mightyReady = undefined; // let the next request retry
    throw err;
  }));
}

/** For scripts and tests: flush and close the connection so the process can exit cleanly. */
export async function closeDb() {
  if (g.__mightyDb) await g.__mightyDb.close();
  g.__mightyDb = undefined;
  g.__mightyReady = undefined;
}

export { schema };
