import { generate } from "./ai";
import { parseVideoId, type Cue, type TranscriptResult } from "./transcript";

/**
 * A second way to get a class transcript, for servers YouTube will not hand captions to: the model is given the
 * YouTube link itself and writes down what was said. A whole class in one go makes the model lose its place and
 * repeat itself, so the recording is listened to in 15-minute pieces, a few at a time, and each piece is checked.
 */
const PIECE_MIN = 15;
const WAVE = 4;
const MAX_PIECES = 16; // four hours

const prompt = (from: number) => `This is one part of the recording of a university class: the part that starts at minute ${from} of the video. Write down what is said in this part, from its start to its end.

- Start a new paragraph about once a minute and begin it with the time in the full video in square brackets, like [${from}:00], [${from + 1}:05]. Use minutes and seconds only, even past the first hour (for example [72:30]).
- Write the words as spoken, in English (translate the occasional Hindi). Keep every number, name, example, question and answer. Do not summarise, skip, repeat yourself, or add commentary.
- If nothing is being said in this part, or this part is past the end of the recording, reply with only: EMPTY`;

const STAMP = /\[(?:(\d{1,2}):)?(\d{1,3}):(\d{2})\]/g;

export function parseTimedText(text: string): Cue[] {
  const cues: Cue[] = [];
  const marks = [...text.matchAll(STAMP)];
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    const t = Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    const body = text
      .slice(m.index! + m[0].length, i + 1 < marks.length ? marks[i + 1].index : undefined)
      .replace(/\s+/g, " ")
      .trim();
    if (!body) continue;
    // sentence-sized lines, so the coverage check has enough pieces to work with
    const sentences = body.match(/[^.?!]+[.?!]+|\S[^.?!]*$/g) ?? [body];
    sentences.forEach((s, k) => cues.push({ t: t + Math.round((k / sentences.length) * 55), text: s.trim() }));
  }
  return cues.filter((c) => c.text);
}

/** Models to use for listening, cheapest first: this is a simple job that uses a lot of input. */
function listenChain(): string[] {
  return (process.env.GEMINI_LISTEN_MODELS ?? "gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-3.5-flash,gemini-3.6-flash")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

type Piece = { cues: Cue[] } | "EMPTY" | { error: string; quota: boolean };

async function listenPiece(videoId: string, index: number): Promise<Piece> {
  const from = index * PIECE_MIN;
  try {
    const text = await generate(
      [
        {
          role: "user",
          parts: [
            { fileData: { fileUri: `https://www.youtube.com/watch?v=${videoId}`, mimeType: "video/*" }, videoMetadata: { startOffset: `${from * 60}s`, endOffset: `${(from + PIECE_MIN) * 60}s` } },
            { text: prompt(from) },
          ],
        },
      ],
      { temperature: 0, maxOutputTokens: 12_000, mediaResolution: "MEDIA_RESOLUTION_LOW" as never },
      { models: listenChain(), timeoutMs: 110_000, attempts: 2 }
    );
    if (/^\s*EMPTY\s*$/i.test(text) || text.trim().length < 80) return "EMPTY";
    // keep only lines that belong to this piece, clamp anything the model mis-timed
    const lo = from * 60;
    const hi = (from + PIECE_MIN) * 60 + 30;
    const cues = parseTimedText(text).map((c) => ({ ...c, t: Math.min(hi, Math.max(lo, c.t)) }));
    if (cues.length < 3) return "EMPTY";
    const unique = new Set(cues.map((c) => c.text)).size / cues.length;
    if (unique < 0.6) return { error: "The model repeated itself", quota: false };
    return { cues };
  } catch (e) {
    const msg = String((e as Error).message ?? e).replace(/\s+/g, " ");
    return { error: msg.slice(0, 200), quota: /RESOURCE_EXHAUSTED|429|quota/i.test(msg) };
  }
}

export async function listenToVideo(videoUrlOrId: string, opts: { budgetMs?: number } = {}): Promise<TranscriptResult> {
  const videoId = /^[\w-]{6,20}$/.test(videoUrlOrId) ? videoUrlOrId : parseVideoId(videoUrlOrId);
  if (!videoId) return { ok: false, reason: "unavailable", message: "That isn't a YouTube link." };
  const started = Date.now();
  const pieces: Piece[] = [];
  for (let wave = 0; wave * WAVE < MAX_PIECES; wave++) {
    if (opts.budgetMs && Date.now() - started > opts.budgetMs) return { ok: false, reason: "error", message: "Ran out of time while listening. It will carry on next time." };
    const batch = await Promise.all(Array.from({ length: WAVE }, (_, k) => listenPiece(videoId, wave * WAVE + k)));
    pieces.push(...batch);
    if (batch[batch.length - 1] === "EMPTY" || typeof batch[batch.length - 1] === "object" && "error" in (batch[batch.length - 1] as object)) break;
  }

  // the class ends at the last piece with speech; anything unreadable before that is a hole
  let last = -1;
  pieces.forEach((p, i) => {
    if (p !== "EMPTY" && "cues" in p) last = i;
  });
  if (last < 0) {
    const err = pieces.find((p): p is { error: string; quota: boolean } => p !== "EMPTY" && "error" in p);
    if (err?.quota) return { ok: false, reason: "blocked", message: "Out of the daily allowance for listening to recordings." };
    if (err) return { ok: false, reason: /private|unavailable|not found|permission|INVALID_ARGUMENT|400/i.test(err.error) ? "live" : "error", message: err.error };
    return { ok: false, reason: "no-captions", message: "The recording has no speech that could be read yet." };
  }
  // one stubborn 15-minute piece (a break, a noisy stretch) must not hold back the notes for the whole class:
  // a long class may skip one unreadable piece, and the notes are written from the rest
  const allowedGaps = last >= 3 ? 1 : 0;
  let gaps = 0;
  for (let i = 0; i < last; i++) {
    const p = pieces[i];
    if (p !== "EMPTY" && "error" in p) {
      const again = await listenPiece(videoId, i);
      if (again !== "EMPTY" && "error" in again) {
        if (again.quota || gaps >= allowedGaps) return { ok: false, reason: again.quota ? "blocked" : "error", message: `Minute ${i * PIECE_MIN} could not be read: ${again.error}` };
        gaps++;
        pieces[i] = "EMPTY";
        continue;
      }
      pieces[i] = again;
    }
  }
  const cues = pieces.slice(0, last + 1).flatMap((p) => (p !== "EMPTY" && "cues" in p ? p.cues : []));
  if (cues.length < 20) return { ok: false, reason: "no-captions", message: "Too little speech was found in the recording." };
  return { ok: true, videoId, cues, durationSec: cues[cues.length - 1].t + 30, language: "en (listened)", auto: true };
}
