import { sql } from "drizzle-orm";
import { db, schema } from "./db";
import { getCurrentUser, type User } from "./auth";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Browsers always send Origin on cross-site POSTs. If it names a different site, refuse. */
function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, "Bad origin");
  }
  if (originHost !== host) throw new HttpError(403, "Cross-site request blocked");
}

/** Reads a JSON body of a sane size. */
export async function readJson<T = Record<string, unknown>>(req: Request, maxBytes = 600_000): Promise<T> {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "Request too large");
  try {
    const v = JSON.parse(text || "{}");
    if (v === null || typeof v !== "object") throw new Error();
    return v as T;
  } catch {
    throw new HttpError(400, "Invalid request body");
  }
}

export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

type Params = Record<string, string>;

/**
 * Wraps an API handler so it only runs for a signed-in student. Anything it throws as an HttpError becomes a clean
 * JSON error; anything else is logged (without the request) and returned as a generic 500.
 */
export function authed<P extends Params = Params>(handler: (req: Request, user: User, ctx: { params: P }) => Promise<Response>) {
  return async (req: Request, ctx: { params: Promise<P> }): Promise<Response> => {
    try {
      if (!SAFE_METHODS.has(req.method)) assertSameOrigin(req);
      const user = await getCurrentUser();
      if (!user) return Response.json({ error: "Please sign in." }, { status: 401 });
      const params = ctx?.params ? await ctx.params : ({} as P);
      return await handler(req, user, { params });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

/** Same protections for routes that must work signed-out (login). */
export function open(handler: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    try {
      if (!SAFE_METHODS.has(req.method)) assertSameOrigin(req);
      return await handler(req);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) return Response.json({ error: err.message }, { status: err.status });
  console.error("api error:", err instanceof Error ? err.message : "unknown");
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

/** Fixed-window rate limit kept in the database, so it holds across serverless instances. */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const now = Date.now();
  const win = windowSec * 1000;
  const [row] = await db
    .insert(schema.rateLimits)
    .values({ key, count: 1, windowStart: now })
    .onConflictDoUpdate({
      target: schema.rateLimits.key,
      set: {
        count: sql`case when ${schema.rateLimits.windowStart} < ${now - win} then 1 else ${schema.rateLimits.count} + 1 end`,
        windowStart: sql`case when ${schema.rateLimits.windowStart} < ${now - win} then ${now} else ${schema.rateLimits.windowStart} end`,
      },
    })
    .returning();
  if (row.count > limit) {
    const retry = Math.max(1, Math.ceil((row.windowStart + win - now) / 1000));
    throw new HttpError(429, `Too many attempts. Try again in ${retry < 90 ? `${retry} seconds` : `${Math.ceil(retry / 60)} minutes`}.`);
  }
}

