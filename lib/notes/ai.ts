import { Type, type ContentListUnion, type GenerateContentConfig } from "@google/genai";
import { getClient, GEMINI_MODEL } from "../gemini";

/**
 * Models to try in order. When one has used up its allowance for the day (the free plan gives each model its own
 * small daily allowance) the next one takes over, so a busy day does not stop the notes.
 * The small "lite" models are left out on purpose: notes they write are noticeably worse, so when the good models
 * are spent the class simply waits for tomorrow.
 */
export function modelChain(): string[] {
  const extra = (process.env.GEMINI_FALLBACK_MODELS ?? "gemini-3.7-flash,gemini-3.8-flash,gemini-3.5-flash").split(",").map((s) => s.trim());
  return [...new Set([GEMINI_MODEL, ...extra].filter(Boolean))];
}

const BUSY = /429|503|500|UNAVAILABLE|overloaded|RESOURCE_EXHAUSTED|fetch failed|timeout|ECONNRESET|abort/i;
const OUT_FOR_TODAY = /PerDay|per day|daily/i;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const CALL_TIMEOUT_MS = 180_000;
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout: the model took too long")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/** One model call, retried when the service is busy and moved to the next model when a model is spent for the day. */
export async function generate(contents: ContentListUnion, config: GenerateContentConfig, opts: { models?: string[]; timeoutMs?: number; attempts?: number } = {}): Promise<string> {
  const ai = getClient();
  const timeout = opts.timeoutMs ?? CALL_TIMEOUT_MS;
  let lastErr: unknown;
  for (const model of opts.models ?? modelChain()) {
    for (let attempt = 0; attempt < (opts.attempts ?? 3); attempt++) {
      try {
        // a call that hangs must not hold up the whole run
        const res = await withTimeout(ai.models.generateContent({ model, contents, config: { ...config, httpOptions: { timeout } } }), timeout + 5_000);
        const text = res.text;
        if (!text) throw new Error("The model returned nothing");
        return text;
      } catch (e) {
        lastErr = e;
        const msg = String((e as Error).message ?? e);
        if (/RESOURCE_EXHAUSTED|429/.test(msg) && OUT_FOR_TODAY.test(msg)) break; // spent for today: try the next model
        if (/"code":404|no longer available|is not found/i.test(msg)) break; // retired model: try the next one
        if (!BUSY.test(msg)) throw e;
        await wait(2500 * (attempt + 1));
      }
    }
  }
  throw lastErr;
}

/** One structured call. A reply that is not valid JSON is asked for again. */
export async function askJson<T>(opts: { prompt: string; schema: object; temperature: number }): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const text = await generate([{ role: "user", parts: [{ text: opts.prompt }] }], { responseMimeType: "application/json", responseSchema: opts.schema, temperature: opts.temperature });
    try {
      return JSON.parse(text) as T;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

export { Type };
