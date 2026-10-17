import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "fs";
import os from "os";
import path from "path";
import * as schema from "./schema";
import { bootstrapDemo } from "./demo";

/** On Vercel (or with DEMO_MODE=1) the app runs on a throwaway database with sample content. */
export const IS_DEMO = !!process.env.VERCEL || process.env.DEMO_MODE === "1";

const dbPath = process.env.DATABASE_PATH || (IS_DEMO ? path.join(os.tmpdir(), "mighty-demo.db") : path.join(process.cwd(), "data", "dev.db"));
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });
export { schema };

if (IS_DEMO) bootstrapDemo(sqlite, db);
