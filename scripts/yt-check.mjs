// Can this machine read YouTube captions? Tries several of YouTube's own app identities and reports each.
//   node scripts/yt-check.mjs [videoId]
const videoId = process.argv[2] ?? "VBkT6Z9RPcM";

const CLIENTS = [
  { name: "ANDROID", id: "3", version: "20.10.38", ua: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip", extra: { androidSdkVersion: 34 } },
  { name: "IOS", id: "5", version: "20.10.4", ua: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)", extra: { deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iPhone", osVersion: "18.3.2.22D82" } },
  { name: "ANDROID_VR", id: "28", version: "1.62.27", ua: "com.google.android.apps.youtube.vr.oculus/1.62.27 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip", extra: { androidSdkVersion: 32, deviceMake: "Oculus", deviceModel: "Quest 3" } },
  { name: "TVHTML5", id: "7", version: "7.20250312.16.00", ua: "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version", extra: {} },
  { name: "WEB_EMBEDDED_PLAYER", id: "56", version: "1.20250310.01.00", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36", extra: {} },
];

let anyOk = false;
for (const c of CLIENTS) {
  try {
    const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": c.ua, "X-YouTube-Client-Name": c.id, "X-YouTube-Client-Version": c.version },
      body: JSON.stringify({ context: { client: { clientName: c.name, clientVersion: c.version, hl: "en", gl: "US", ...c.extra } }, videoId, contentCheckOk: true, racyCheckOk: true }),
      signal: AbortSignal.timeout(20000),
    });
    const j = await res.json();
    const status = j.playabilityStatus?.status;
    const tracks = j.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
    let chars = 0;
    if (tracks.length) {
      const u = new URL(tracks[0].baseUrl);
      u.searchParams.set("fmt", "json3");
      const t = await fetch(u, { headers: { "User-Agent": c.ua }, signal: AbortSignal.timeout(30000) });
      chars = (await t.text()).length;
    }
    if (chars > 1000) anyOk = true;
    console.log(`${c.name.padEnd(20)} http ${res.status}  status ${status}  tracks ${tracks.length}  caption bytes ${chars}  ${(j.playabilityStatus?.reason ?? "").slice(0, 60)}`);
  } catch (e) {
    console.log(`${c.name.padEnd(20)} ERROR ${String(e.message).slice(0, 80)}`);
  }
}
console.log(anyOk ? "RESULT: captions readable from here" : "RESULT: blocked from here");
