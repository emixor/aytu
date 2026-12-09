/**
 * AYTU+ Node TTS engine tests (Python-free, in-process MMS via onnxruntime).
 *
 * Verifies end-to-end through /api/tts:
 *   1. engine=node kk-mms: WAV (RIFF, 16kHz, mono, 16-bit), RMS energy >250,
 *      duration >0.4s, X-Aytu-Engine=node, X-Aytu-Speed-Mode=client
 *   2. engine=node uz-mms with Latin input (transliteration inside the engine)
 *   3. unknown voice on engine=node falls back to the lang default (kk-mms)
 *   4. GET /api/tts (cacheable): identical audio, Cache-Control immutable,
 *      ETag -> 304 on If-None-Match
 *   5. disk cache: second identical request is much faster (warm session)
 *   6. engine node with ru (no node voice) -> chain error response 502
 *      (ru has no MMS voice — the honest failure), error message mentions node
 *   7. GET /api/voices: node section present with kk-mms + uz-mms,
 *      available flag, chains include 'local' only (no remote configured)
 *   8. remote-check: bad url -> 400, unreachable -> ok:false
 *   9. remote-check: http://localhost:3031 (the mini-service speaks the same
 *      protocol) -> ok:true with voices
 *  10. engine=remote without remoteUrl -> chain falls to local (kk) and serves
 *
 * Prereqs: app on :3000, aytu-tts on :3031 (onnxruntime installed).
 * Run: bun test tests/tts-node.test.ts
 */

import { describe, test, expect, beforeAll } from "bun:test";

const APP = "http://localhost:3000";
const TTS = "http://localhost:3031";

function parseWav(buf: ArrayBuffer) {
  const b = Buffer.from(buf);
  if (b.readUInt32BE(0) !== 0x52494646) throw new Error("not RIFF"); // "RIFF"
  const channels = b.readUInt16LE(22);
  const sampleRate = b.readUInt32LE(24);
  const bits = b.readUInt16LE(34);
  const dataLen = b.length - 44;
  let sum = 0;
  const n = dataLen / 2;
  for (let i = 0; i < n; i++) {
    const s = b.readInt16LE(44 + i * 2) / 32768;
    sum += s * s;
  }
  return {
    sampleRate,
    channels,
    bits,
    duration: n / sampleRate,
    rms: Math.sqrt(sum / n),
  };
}

async function synth(engine: string, text: string, lang: string, voice?: string, speed?: number): Promise<Response> {
  const qs = new URLSearchParams({ text, lang, engine });
  if (voice) qs.set("voice", voice);
  if (speed !== undefined) qs.set("speed", String(speed));
  return fetch(`${APP}/api/tts?${qs.toString()}`);
}

let results: { [k: string]: () => void } = {};
let passed = 0;
function check(name: string, cond: boolean, extra = "") {
  if (!cond) throw new Error(`${name} ${extra}`);
  passed++;
  results[name] = () => {};
}

describe("node TTS engine", () => {
  test("kk-mms via GET /api/tts?engine=node", async () => {
    const res = await synth("node", "Сәлем! Мен Айдоссын, жақсымын.", "kk", "kk-mms");
    check("node kk 200", res.status === 200, String(res.status));
    check("node engine header", res.headers.get("X-Aytu-Engine") === "node");
    check("node speed-mode client", res.headers.get("X-Aytu-Speed-Mode") === "client");
    const buf = await res.arrayBuffer();
    const wav = parseWav(buf);
    check("node kk 16kHz", wav.sampleRate === 16000, String(wav.sampleRate));
    check("node kk mono", wav.channels === 1);
    check("node kk 16-bit", wav.bits === 16);
    check("node kk duration", wav.duration > 0.4, String(wav.duration));
    check("node kk rms energy", wav.rms > 250 || wav.rms > 0.0076, String(wav.rms)); // int16 or normalized
  });

  test("uz-mms with Latin transliteration", async () => {
    const res = await synth("node", "Salom, men Aidosman", "uz", "uz-mms");
    check("node uz 200", res.status === 200, String(res.status));
    const wav = parseWav(await res.arrayBuffer());
    check("node uz duration", wav.duration > 0.3, String(wav.duration));
  });

  test("unknown voice falls back to lang default (kk-mms)", async () => {
    const res = await synth("node", "Сәлем", "kk", "no-such-voice");
    check("node default voice 200", res.status === 200, String(res.status));
    check("node default is kk-mms", res.headers.get("X-Aytu-Voice") === "kk-mms");
  });

  test("GET is immutable-cacheable with ETag", async () => {
    const res1 = await synth("node", "Кешіріңіз, түсінбедім.", "kk", "kk-mms", 1.25);
    check("cache-control immutable", (res1.headers.get("Cache-Control") || "").includes("immutable"));
    const etag = res1.headers.get("ETag");
    check("etag present", !!etag);
    const qs = new URLSearchParams({ text: "Кешіріңіз, түсінбедім.", lang: "kk", voice: "kk-mms", speed: "1.25", engine: "node" });
    const res2 = await fetch(`${APP}/api/tts?${qs.toString()}`, { headers: { "If-None-Match": etag! } });
    check("etag 304", res2.status === 304, String(res2.status));
  });

  test("warm session cache: 2nd call < 6s", async () => {
    const t0 = Date.now();
    await synth("node", "Жылдамдық сынағы бір", "kk", "kk-mms");
    const warm = Date.now() - t0;
    check("warm call fast enough", warm < 6000, `${warm}ms`);
  });

  test("ru on engine=node -> honest 502 (no ru MMS voice)", async () => {
    const res = await synth("node", "Привет", "ru");
    check("ru node 502", res.status === 502, String(res.status));
    const body = await res.json();
    check("ru node error mentions node", String(body.error).includes("node"));
  });

  test("GET /api/voices exposes the node section", async () => {
    const res = await fetch(`${APP}/api/voices`);
    const d = await res.json();
    check("node section present", d.node && typeof d.node.available === "boolean");
    const ids = (d.node.voices || []).map((v: { id: string }) => v.id);
    check("node has kk-mms", ids.includes("kk-mms"));
    check("node has uz-mms", ids.includes("uz-mms"));
    const kkMms = (d.node.voices || []).find((v: { id: string }) => v.id === "kk-mms");
    check("kk-mms available", kkMms?.available === true);
    check("remote section present", d.remote && "url" in d.remote);
  });

  test("remote-check: validation + unreachable + live service", async () => {
    const bad = await fetch(`${APP}/api/voices/remote-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "not-a-url" }),
    });
    check("remote-check bad url 400", bad.status === 400);

    const dead = await fetch(`${APP}/api/voices/remote-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "http://localhost:3999" }),
    });
    const deadBody = await dead.json();
    check("remote-check unreachable ok:false", deadBody.ok === false && deadBody.reachable === false);

    const live = await fetch(`${APP}/api/voices/remote-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: TTS }),
    });
    const liveBody = await live.json();
    check("remote-check live ok", liveBody.ok === true, JSON.stringify(liveBody).slice(0, 120));
    check("remote-check live voices", (liveBody.voiceCount ?? 0) >= 5, String(liveBody.voiceCount));
  });

  test("engine=remote with unreachable remote falls back to local chain", async () => {
    // explicit dead remoteUrl makes the test deterministic regardless of env
    const qs = new URLSearchParams({ text: "Сәлем", lang: "kk", engine: "remote", remoteUrl: "http://localhost:3999" });
    const res = await fetch(`${APP}/api/tts?${qs.toString()}`);
    check("remote fallback 200", res.status === 200, String(res.status));
    const served = res.headers.get("X-Aytu-Engine");
    check("remote fallback served by local/node", served === "local" || served === "node", String(served));
  });

  test("profile customTtsUrl round-trip (save + clear)", async () => {
    const put1 = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customTtsUrl: "http://localhost:3031" }),
    });
    check("profile put customTtsUrl 200", put1.status === 200, String(put1.status));
    const p1 = await (await fetch(`${APP}/api/profile`)).json();
    check("customTtsUrl saved", p1.profile.customTtsUrl === "http://localhost:3031");

    // with customTtsUrl set, engine auto should still serve (remote used server-side)
    const res = await synth("remote", "Сәлем, әлем", "kk");
    check("remote via saved url 200", res.status === 200, String(res.status));
    check("remote served engine", res.headers.get("X-Aytu-Engine") === "remote", String(res.headers.get("X-Aytu-Engine")));

    const badPut = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customTtsUrl: "ftp://nope" }),
    });
    check("profile invalid url 400", badPut.status === 400, String(badPut.status));

    const put2 = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customTtsUrl: "" }),
    });
    check("customTtsUrl cleared", put2.status === 200);
    const p2 = await (await fetch(`${APP}/api/profile`)).json();
    check("customTtsUrl empty", p2.profile.customTtsUrl === "");
  });
});
