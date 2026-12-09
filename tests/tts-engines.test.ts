/**
 * AYTU+ cloud TTS engine tests (cartesia / deepgram / gtranslate).
 *
 * Verifies the additive engine layer end-to-end through POST /api/tts:
 *   1. Cartesia Sonic: ru WAV (RIFF, pcm_f32le 44.1kHz), >20KB, duration >0.5s
 *   2. Cartesia voice routing (daniel)
 *   3-4. DeepGram Aura 2: en MP3 (0xFF sync / ID3), andromeda + asteria
 *   5-6. gtranslate: ru MP3 + 320-char chunked concatenation (>50KB)
 *   7. kk on cartesia falls back to local (kk-issai)
 *   8. en explicit gtranslate
 *   9. ru auto still prefers local (unchanged behaviour)
 *  10. GET /api/voices: 3 engines, configured flags, resolved chains
 *  11. unknown engine -> 400
 *  12. ETag: identical cartesia request + If-None-Match -> 304
 *  13. new local voices kk-raya + ru-dmitri on :3031 (6 local voices total)
 *  14. SPEED_UNBAKED_ENGINES export
 *  15. engineChain() unit behaviour
 *
 * Prereqs: app on :3000, aytu-tts on :3031, CARTESIA_API_KEY/DEEPGRAM_API_KEY set.
 * Run: bun test tests/tts-engines.test.ts
 */

import { describe, test, expect, beforeAll } from "bun:test";
import { SPEED_UNBAKED_ENGINES } from "../src/lib/tts-providers";
import { engineChain } from "../src/lib/tts-server";

const APP = "http://localhost:3000";
const TTS = "http://localhost:3031";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

/** fetch with retry on transport errors / 5xx (cloud APIs can be flaky). */
async function fetchRetry(url: string, init?: RequestInit, tries = 3): Promise<Response> {
  let lastErr: unknown = new Error("no attempt");
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, init);
      if (res.status < 500 || i === tries - 1) return res;
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, 500 * (i + 1)));
  }
  throw lastErr;
}

interface TtsResult {
  status: number;
  headers: Headers;
  buf: ArrayBuffer;
}

async function tts(body: Record<string, unknown>, headers?: Record<string, string>): Promise<TtsResult> {
  const res = await fetchRetry(`${APP}/api/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  return { status: res.status, headers: res.headers, buf: await res.arrayBuffer() };
}

function isRiff(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 4) return false;
  const b = new Uint8Array(buf, 0, 4);
  return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46; // "RIFF"
}

function isMp3Head(buf: ArrayBuffer): boolean {
  const b = new Uint8Array(buf, 0, Math.min(3, buf.byteLength));
  if (b.length < 2) return false;
  if (b[0] === 0xff && (b[1] & 0xf0) === 0xf0) return true; // MPEG frame sync
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return true; // "ID3"
  return false;
}

/** WAV duration from the RIFF header (16/32-bit, streamed sizes). */
function wavDurationSec(buf: ArrayBuffer): number {
  try {
    if (buf.byteLength < 44 || !isRiff(buf)) return 0;
    const dv = new DataView(buf);
    let offset = 12;
    let sampleRate = 0;
    let bitsPerSample = 16;
    let channels = 1;
    while (offset + 8 <= buf.byteLength) {
      const id = String.fromCharCode(
        dv.getUint8(offset), dv.getUint8(offset + 1), dv.getUint8(offset + 2), dv.getUint8(offset + 3)
      );
      const size = dv.getUint32(offset + 4, true);
      if (id === "fmt ") {
        channels = dv.getUint16(offset + 10, true) || 1;
        sampleRate = dv.getUint32(offset + 12, true);
        bitsPerSample = dv.getUint16(offset + 22, true) || 16;
      } else if (id === "data") {
        if (!sampleRate) return 0;
        const dataLen =
          size === 0xffffffff || size === 0
            ? buf.byteLength - (offset + 8)
            : Math.min(size, buf.byteLength - (offset + 8));
        return dataLen / (sampleRate * (bitsPerSample / 8) * channels);
      }
      if (size === 0xffffffff) break;
      offset += 8 + size + (size % 2);
    }
  } catch {
    // fall through
  }
  return 0;
}

// ---------------------------------------------------------------------------
// suite
// ---------------------------------------------------------------------------

beforeAll(async () => {
  const res = await fetch(`${APP}/api/health`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("app not reachable on :3000");
});

describe("Cartesia Sonic engine", () => {
  test("ru synthesis: 200 + X-Aytu-Engine=cartesia + audio/wav RIFF >20KB, duration >0.5s", async () => {
    const r = await tts({ text: "Привет! Меня зовут Айдос.", lang: "ru", engine: "cartesia" });
    expect(r.status).toBe(200);
    expect(r.headers.get("X-Aytu-Engine")).toBe("cartesia");
    expect(r.headers.get("Content-Type")).toBe("audio/wav");
    expect(isRiff(r.buf)).toBe(true);
    expect(r.buf.byteLength).toBeGreaterThan(20_000);
    const dur = Number(r.headers.get("X-Aytu-Duration")) || wavDurationSec(r.buf);
    expect(dur).toBeGreaterThan(0.5);
  }, 60_000);

  test("voice daniel: X-Aytu-Voice contains the daniel id", async () => {
    const r = await tts({ text: "Привет, это голос Дэниела.", lang: "ru", engine: "cartesia", voice: "daniel" });
    expect(r.status).toBe(200);
    expect(r.headers.get("X-Aytu-Voice") ?? "").toContain("daniel");
  }, 60_000);
});

describe("DeepGram Aura 2 engine", () => {
  test("en + andromeda: 200 + audio/mpeg + X-Aytu-Engine=deepgram + MP3 head", async () => {
    const r = await tts({ text: "Hello world, testing DeepGram.", lang: "en", engine: "deepgram", voice: "andromeda" });
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(r.headers.get("X-Aytu-Engine")).toBe("deepgram");
    expect(isMp3Head(r.buf)).toBe(true);
  }, 60_000);

  test("voice asteria: 200", async () => {
    const r = await tts({ text: "Asteria voice check.", lang: "en", engine: "deepgram", voice: "asteria" });
    expect(r.status).toBe(200);
    expect(r.headers.get("X-Aytu-Voice") ?? "").toContain("asteria");
  }, 60_000);
});

describe("gtranslate engine", () => {
  test("ru: 200 + audio/mpeg + X-Aytu-Engine=gtranslate", async () => {
    const r = await tts({ text: "Привет, друг", lang: "ru", engine: "gtranslate" });
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(r.headers.get("X-Aytu-Engine")).toBe("gtranslate");
    expect(isMp3Head(r.buf)).toBe(true);
  }, 60_000);

  test("320-char ru text: chunked concatenation >50KB", async () => {
    const long = ("Привет, друг, как твои дела сегодня? ").repeat(10).slice(0, 320);
    expect(long.length).toBe(320);
    const r = await tts({ text: long, lang: "ru", engine: "gtranslate" });
    expect(r.status).toBe(200);
    expect(r.headers.get("X-Aytu-Engine")).toBe("gtranslate");
    expect(r.buf.byteLength).toBeGreaterThan(50_000);
  }, 60_000);
});

describe("engine fallback chain", () => {
  test("kk on cartesia falls back to local kk-issai", async () => {
    const r = await tts({ text: "Сәлеметсіз бе", lang: "kk", engine: "cartesia" });
    expect(r.status).toBe(200);
    expect(r.headers.get("X-Aytu-Engine")).toBe("local");
    expect(r.headers.get("X-Aytu-Voice")).toBe("kk-issai");
  }, 60_000);

  test("en explicit gtranslate is served by gtranslate", async () => {
    const r = await tts({ text: "Hello", lang: "en", engine: "gtranslate" });
    expect(r.status).toBe(200);
    expect(r.headers.get("X-Aytu-Engine")).toBe("gtranslate");
  }, 60_000);

  test("ru auto still prefers local (unchanged)", async () => {
    const r = await tts({ text: "Привет", lang: "ru", engine: "auto" });
    expect(r.status).toBe(200);
    expect(r.headers.get("X-Aytu-Engine")).toBe("local");
  }, 60_000);
});

describe("GET /api/voices engine registry", () => {
  test("3 engines, all configured, chains for ru/kk resolved", async () => {
    const res = await fetch(`${APP}/api/voices`, { signal: AbortSignal.timeout(15_000) });
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(Array.isArray(d.engines)).toBe(true);
    expect(d.engines.length).toBe(3);
    const byId = Object.fromEntries(d.engines.map((e: { id: string }) => [e.id, e]));
    expect(byId.cartesia.configured).toBe(true);
    expect(byId.deepgram.configured).toBe(true);
    expect(byId.gtranslate.configured).toBe(true);
    // 'remote' appears when a remote API is configured (env or profile)
    const strip = (a: string[]) => a.filter((x) => x !== "remote");
    expect(strip(d.chains.ru)).toEqual(["local", "cartesia", "gtranslate", "cloud"]);
    expect(strip(d.chains.kk)).toEqual(["local", "cloud"]);
  }, 30_000);
});

describe("error handling + caching", () => {
  test("unknown engine 'elevenlabs' -> 400", async () => {
    const r = await tts({ text: "тест", lang: "ru", engine: "elevenlabs" });
    expect(r.status).toBe(400);
  }, 30_000);

  test("ETag: identical cartesia request + If-None-Match -> 304", async () => {
    const body = { text: "Этаг проверка cartesia.", lang: "ru", engine: "cartesia" };
    const first = await tts(body);
    expect(first.status).toBe(200);
    const etag = first.headers.get("ETag");
    expect(etag).toBeTruthy();
    const second = await tts(body, { "If-None-Match": etag! });
    expect(second.status).toBe(304);
    expect(second.buf.byteLength).toBe(0);
  }, 60_000);
});

describe("new local voices (kk-raya, ru-dmitri)", () => {
  test("kk-raya + ru-dmitri synthesize directly on :3031 (RIFF, >30KB)", async () => {
    for (const [voice, text] of [
      ["kk-raya", "Сәлеметсіз бе! Менің атым Рая, мен жаңа дауыспен сөйлеймін."],
      ["ru-dmitri", "Привет! Меня зовут Дмитрий, я новый русский голос для офлайн режима."],
    ] as const) {
      const res = await fetchRetry(`${TTS}/api/synthesize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice, speed: 1.0 }),
        signal: AbortSignal.timeout(90_000),
      });
      expect(res.status, `${voice} -> ${res.status}`).toBe(200);
      const buf = await res.arrayBuffer();
      expect(isRiff(buf), `${voice} RIFF`).toBe(true);
      expect(buf.byteLength, `${voice} bytes`).toBeGreaterThan(30_000);
    }
  }, 180_000);

  test("/api/voices lists 6+ local voices, all available", async () => {
    const res = await fetch(`${APP}/api/voices`);
    const d = await res.json();
    const entries = Object.values(d.local ?? {}) as { available: boolean }[];
    expect(entries.length).toBeGreaterThanOrEqual(9);
    // all MANIFEST voices available (custom test voices may come and go)
    for (const id of ["kk-issai", "kk-raya", "kk-iseke", "kk-mms", "ru-irina", "ru-dmitri", "ru-denis", "ru-ruslan", "uz-mms"]) {
      expect(d.local[id], `local voice ${id}`).toBeDefined();
      expect(d.local[id].available, `local voice ${id} available`).toBe(true);
    }
  }, 30_000);
});

describe("unit: provider constants + engineChain", () => {
  test("SPEED_UNBAKED_ENGINES deep-equals [deepgram, gtranslate]", () => {
    expect(SPEED_UNBAKED_ENGINES).toEqual(["deepgram", "gtranslate"]);
  });

  test("engineChain resolves expected orders", () => {
    expect(engineChain("cartesia", "ru")).toEqual(["cartesia", "local", "gtranslate", "cloud"]);
    expect(engineChain("auto", "kk")).toEqual(["local", "cloud"]);
    expect(engineChain("auto", "en")).toEqual(["local", "deepgram", "cartesia", "gtranslate", "cloud"]);
    expect(engineChain("local", "ru")).toEqual(["local"]);
  });
});
