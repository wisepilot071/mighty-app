/**
 * Fetches the captions of a public YouTube video (class recordings are YouTube lives). No API key and no extra
 * packages: it asks YouTube the same question its own mobile app asks and reads the caption track.
 */

const CLIENT_VERSION = "20.10.38";
const UA = `com.google.android.youtube/${CLIENT_VERSION} (Linux; U; Android 14) gzip`;

export interface Cue {
  /** seconds from the start of the video */
  t: number;
  text: string;
}

export type TranscriptResult =
  | { ok: true; videoId: string; cues: Cue[]; durationSec: number; language: string; auto: boolean }
  | { ok: false; reason: "live" | "no-captions" | "unavailable" | "blocked" | "error"; message: string };

export function parseVideoId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname === "youtu.be") return u.pathname.slice(1).split("/")[0] || null;
    if (!/(^|\.)youtube\.com$/.test(u.hostname)) return null;
    const v = u.searchParams.get("v");
    if (v) return v;
    const m = u.pathname.match(/^\/(?:live|embed|shorts|v)\/([\w-]{6,20})/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  kind?: string;
  name?: { simpleText?: string };
}

async function getPlayer(videoId: string) {
  const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": UA, "X-YouTube-Client-Name": "3", "X-YouTube-Client-Version": CLIENT_VERSION },
    body: JSON.stringify({
      context: { client: { clientName: "ANDROID", clientVersion: CLIENT_VERSION, androidSdkVersion: 34, hl: "en", gl: "US" } },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 429) throw Object.assign(new Error("YouTube is rate limiting this server"), { blocked: true });
  if (!res.ok) throw new Error(`YouTube answered ${res.status}`);
  return (await res.json()) as {
    playabilityStatus?: { status?: string; reason?: string };
    videoDetails?: { isLive?: boolean; isLiveContent?: boolean; isUpcoming?: boolean; lengthSeconds?: string };
    captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: CaptionTrack[] } };
  };
}

function pickTrack(tracks: CaptionTrack[]): { track: CaptionTrack; translate: boolean } {
  const en = (t: CaptionTrack) => t.languageCode.toLowerCase().startsWith("en");
  const manual = tracks.find((t) => en(t) && t.kind !== "asr");
  if (manual) return { track: manual, translate: false };
  const auto = tracks.find((t) => en(t));
  if (auto) return { track: auto, translate: false };
  return { track: tracks[0], translate: true };
}

const clean = (s: string) =>
  s
    .replace(/\[(?:music|applause|laughter|inaudible|silence)\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

export async function fetchTranscript(videoUrlOrId: string): Promise<TranscriptResult> {
  const videoId = /^[\w-]{6,20}$/.test(videoUrlOrId) ? videoUrlOrId : parseVideoId(videoUrlOrId);
  if (!videoId) return { ok: false, reason: "unavailable", message: "That isn't a YouTube link." };
  try {
    const p = await getPlayer(videoId);
    const status = p.playabilityStatus?.status;
    if (p.videoDetails?.isLive || p.videoDetails?.isUpcoming) return { ok: false, reason: "live", message: "The class is still live (or hasn't started)." };
    const why = p.playabilityStatus?.reason ?? "";
    if (status === "LOGIN_REQUIRED" || /not a bot|sign in to confirm/i.test(why)) return { ok: false, reason: "blocked", message: "YouTube will not hand captions to this server." };
    if (status && status !== "OK") return { ok: false, reason: "unavailable", message: why || `Video not available (${status}).` };
    const tracks = p.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
    if (!tracks.length) return { ok: false, reason: "no-captions", message: "YouTube hasn't produced captions for this recording yet." };

    const { track, translate } = pickTrack(tracks);
    const url = new URL(track.baseUrl);
    url.searchParams.set("fmt", "json3");
    if (translate) url.searchParams.set("tlang", "en");
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30_000) });
    if (res.status === 429) return { ok: false, reason: "blocked", message: "YouTube is rate limiting this server." };
    if (!res.ok) return { ok: false, reason: "error", message: `Caption download answered ${res.status}` };
    const body = await res.text();
    if (!body.trim()) return { ok: false, reason: "blocked", message: "YouTube returned empty captions to this server." };
    const json = JSON.parse(body) as { events?: { tStartMs?: number; segs?: { utf8?: string }[] }[] };
    const cues: Cue[] = [];
    for (const ev of json.events ?? []) {
      if (!ev.segs) continue;
      const text = clean(ev.segs.map((s) => s.utf8 ?? "").join(""));
      if (text) cues.push({ t: Math.round((ev.tStartMs ?? 0) / 1000), text });
    }
    if (!cues.length) return { ok: false, reason: "no-captions", message: "The caption track was empty." };
    const last = cues[cues.length - 1].t;
    return { ok: true, videoId, cues, durationSec: Number(p.videoDetails?.lengthSeconds) || last, language: translate ? "en (translated)" : track.languageCode, auto: track.kind === "asr" };
  } catch (e) {
    const err = e as Error & { blocked?: boolean };
    return { ok: false, reason: err.blocked ? "blocked" : "error", message: err.message.slice(0, 200) };
  }
}

const stamp = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** The transcript as text with a [m:ss] marker roughly every minute, which helps both the writer and the coverage check. */
export function transcriptText(cues: Cue[]): string {
  const out: string[] = [];
  let nextMark = 0;
  for (const c of cues) {
    if (c.t >= nextMark) {
      out.push(`\n[${stamp(c.t)}] `);
      nextMark = c.t + 60;
    }
    out.push(c.text + " ");
  }
  return out.join("").replace(/ +\n/g, "\n").trim();
}
