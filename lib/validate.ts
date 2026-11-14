import { z } from "zod";
import { HttpError, readJson } from "./http";
import { EVENT_TYPES, PLAN_MODES, PRIORITIES, TASK_STATUSES, TASK_TYPES } from "./types";

/** Shared field rules. Request bodies are parsed with these, so unknown fields are dropped and values are bounded. */
export const priority = z.enum(PRIORITIES);
export const taskType = z.enum(TASK_TYPES);
export const taskStatus = z.enum(TASK_STATUSES);
export const eventType = z.enum(EVENT_TYPES);
export const planMode = z.enum(PLAN_MODES);
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "must be a time like 18:30");
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date like 2026-11-20");
export const id = z.string().min(8).max(64);
/** An id taken from a URL path. Anything malformed is simply "not found". */
export function pathId(value: string): string {
  const r = id.safeParse(value);
  if (!r.success) throw new HttpError(404, "Not found");
  return r.data;
}
export const text = (max: number, min = 0) => z.string().trim().min(min).max(max);
export const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be a hex colour");

export async function parseBody<S extends z.ZodType>(req: Request, schema: S, maxBytes?: number): Promise<z.infer<S>> {
  const raw = await readJson(req, maxBytes);
  const r = schema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new HttpError(400, issue ? `${issue.path.join(".") || "request"}: ${issue.message}` : "Invalid request");
  }
  return r.data;
}

export function parseQuery<S extends z.ZodType>(url: URL, schema: S): z.infer<S> {
  const r = schema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!r.success) throw new HttpError(400, "Invalid query");
  return r.data;
}
