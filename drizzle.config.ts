import { defineConfig } from "drizzle-kit";

// Only used to generate SQL (npx drizzle-kit generate); the app applies it itself on start (lib/db/index.ts).
export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
});
