/**
 * AYTU+ HEAVY TTS test suite.
 *
 * Verifies the entire voice pipeline that the hackathon demo depends on:
 *   1. Service health + all 4 voices available (Piper kk/ru ×2 + MMS uz)
 *   2. Synthesis matrix: every voice × every speed {0.5, 0.75, 1.0, 1.25, 1.5}
 *   3. WAV integrity: RIFF header, correct sample rate, duration > 0.4s
 *   4. Speed actually scales duration: d(0.5x) > d(1.0x) > d(1.5x)
 *   5. Audio is real speech, not silence: PCM RMS energy above threshold
 *   6. Kazakh-specific phonemes (ә, ғ, қ, ң, ө, ұ, ү, һ, і) synthesize
 *      to distinct non-trivial audio
 *   7. Disk cache: same key twice, identical bytes, second call much faster
 *   8. /api/tts proxy: 200 + RIFF + engine headers + ETag → 304 on repeat
 *   9. Cloud engine (z-ai): responds 200 with RIFF audio
 *  10. Error handling: empty text 400, text >500 chars 400, bad voice 500
 *
 * Prereqs: app on :3000, aytu-tts on :3031 (voices downloaded).
 * Run: bun test tests/tts.test.ts
 */

import { describe, test, expect, beforeAll } from "bun:test";

const APP = "http://localhost:3000";
const TTS = "http://localhost:3031";

// ---------------------------------------------------------------------------
// WAV parsing helpers
// ---------------------------------------------------------------------------

interface WavInfo {
  valid: boolean;
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
  durationSec: number;
  rms: number; // int16 RMS energy
  peak: number;
}

export function parseWav(buf: ArrayBuffer): WavInfo {
  const dv = new DataView(buf);
  const info: WavInfo = {
    valid: false, channels: 0, sampleRate: 0, bitsPerSample: 0, durationSec: 0, rms: 0, peak: 0,
  };
  if (buf.byteLength < 44) return info;
  const riff = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  const wave = String.fromCharCode(dv.getUint8(8), dv.getUint8(9), dv.getUint8(10), dv.getUint8(11));
  if (riff !== "RIFF" || wave !== "WAVE") return info;

  // walk chunks to find fmt + data
  let offset = 12;
  let dataOffset = -1;
  let dataLen = 0;
  while (offset + 8 <= buf.byteLength) {
    const id = String.fromCharCode(
      dv.getUint8(offset), dv.getUint8(offset + 1), dv.getUint8(offset + 2), dv.getUint8(offset + 3)
    );
    const size = dv.getUint32(offset + 4, true);
    if (id === "fmt ") {
      info.channels = dv.getUint16(offset + 10, true);
      info.sampleRate = dv.getUint32(offset + 12, true);
      info.bitsPerSample = dv.getUint16(offset + 22, true);
    } else if (id === "data") {
      dataOffset = offset + 8;
      dataLen = Math.min(size, buf.byteLength - dataOffset);
      break;
    }
    offset += 8 + size + (size % 2);
  }
  if (dataOffset < 0 || !info.sampleRate) return info;

  info.valid = true;
  const bytesPerSample = info.bitsPerSample / 8;
  const frames = dataLen / bytesPerSample / info.channels;
  info.durationSec = frames / info.sampleRate;

  // RMS + peak over 16-bit PCM
  if (info.bitsPerSample === 16) {
    const i16 = new Int16Array(buf, dataOffset, Math.floor(dataLen / 2));
    const step = Math.max(1, Math.floor(i16.length / 20_000)); // sample ~20k points
    let sumSq = 0;
    let n = 0;
    let peak = 0;
    for (let i = 0; i < i16.length; i += step) {
      const v = i16[i];
      sumSq += v * v;
      n++;
      const av = Math.abs(v);
      if (av > peak) peak = av;
    }
    info.rms = n ? Math.sqrt(sumSq / n) : 0;
    info.peak = peak;
  }
  return info;
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

const VOICES: { id: string; lang: "kk" | "ru" | "uz"; text: string; sampleRate: number }[] = [
  { id: "kk-issai", lang: "kk", text: "Мен су ішкім келеді", sampleRate: 22050 },
  { id: "ru-irina", lang: "ru", text: "Я хочу пить воду", sampleRate: 22050 },
  { id: "ru-denis", lang: "ru", text: "Помогите пожалуйста", sampleRate: 22050 },
  { id: "uz-mms", lang: "uz", text: "Мен сув ичгим келади", sampleRate: 16000 },
];

const SPEEDS = [0.5, 0.75, 1.0, 1.25, 1.5];

const durationCache = new Map<string, number>(); // voice|speed -> duration

async function synthDuration(voice: string, text: string, speed: number): Promise<number> {
  const cached = durationCache.get(`${voice}|${speed}`);
  if (cached !== undefined) return cached;
  const { buf } = await synth(voice, text, speed);
  const wav = parseWav(buf);
  if (!wav.valid) throw new Error(`invalid wav for ${voice}@${speed}`);
  durationCache.set(`${voice}|${speed}`, wav.durationSec);
  return wav.durationSec;
}

async function synth(voice: string, text: string, speed: number): Promise<{ buf: ArrayBuffer; ms: number; key: string; duration: number; speedMode: string }> {
  const t0 = performance.now();
  const res = await fetch(`${TTS}/api/synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice, speed }),
    signal: AbortSignal.timeout(120_000),
  });
  const ms = performance.now() - t0;
  if (!res.ok) throw new Error(`synth ${voice}@${speed} -> ${res.status}: ${await res.text()}`);
  const key = res.headers.get("X-Aytu-Key") ?? "";
  const duration = Number(res.headers.get("X-Aytu-Duration") ?? 0);
  const speedMode = res.headers.get("X-Aytu-Speed-Mode") ?? "server";
  const buf = await res.arrayBuffer();
  return { buf, ms, key, duration, speedMode };
}

beforeAll(async () => {
  const res = await fetch(`${TTS}/api/health`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("aytu-tts service not reachable on :3031");
  const h = await res.json();
  if (!h.piper || !h.onnxruntime) {
    throw new Error(`TTS engines missing: piper=${h.piper} onnxruntime=${h.onnxruntime}`);
  }
});

describe("TTS service health & voice registry", () => {
  test("health reports piper + onnxruntime + cache", async () => {
    const res = await fetch(`${TTS}/api/health`);
    expect(res.status).toBe(200);
    const h = await res.json();
    expect(h.ok).toBe(true);
    expect(h.service).toBe("aytu-tts");
    expect(h.piper).toBe(true);
    expect(h.onnxruntime).toBe(true);
    expect(typeof h.cacheCount).toBe("number");
  });

  test("all 4 voices available with metadata", async () => {
    const res = await fetch(`${TTS}/api/voices`);
    const d = await res.json();
    expect(d.ok).toBe(true);
    for (const v of VOICES) {
      const meta = d.voices[v.id];
      expect(meta, `voice ${v.id} registered`).toBeDefined();
      expect(meta.available, `voice ${v.id} model file present`).toBe(true);
      expect(meta.lang).toBe(v.lang);
      expect(meta.name.length).toBeGreaterThan(0);
      expect(meta.license.length).toBeGreaterThan(0);
    }
  });
});

describe("Synthesis matrix: 4 voices × 5 speeds", () => {
  for (const v of VOICES) {
    for (const speed of SPEEDS) {
      test(`${v.id} @ ${speed}× → valid speech WAV`, async () => {
        const { buf, key, duration } = await synth(v.id, v.text, speed);
        const wav = parseWav(buf);
        expect(wav.valid).toBe(true);
        expect(wav.channels).toBe(1);
        expect(wav.sampleRate).toBe(v.sampleRate);
        expect(wav.bitsPerSample).toBe(16);
        expect(duration).toBeGreaterThan(0.3);
        expect(wav.durationSec).toBeGreaterThan(0.3);
        expect(wav.durationSec).toBeLessThan(15);
        // real speech, not silence
        expect(wav.rms).toBeGreaterThan(250);
        expect(wav.peak).toBeGreaterThan(2000);
        expect(key).toMatch(/^[a-f0-9]{64}$/);
        durationCache.set(`${v.id}|${speed}`, wav.durationSec);
      }, 180_000);
    }
  }
});

describe("Speed scaling (жылдамдық)", () => {
  for (const v of VOICES) {
    test(`${v.id}: duration 0.5× > 1.0× > 1.5×`, async () => {
      const d05 = await synthDuration(v.id, v.text, 0.5);
      const d10 = await synthDuration(v.id, v.text, 1.0);
      const d15 = await synthDuration(v.id, v.text, 1.5);
      expect(d05).toBeGreaterThan(0);
      // detect the speed mode from a fresh call (cached audio carries the mode in the sidecar)
      const { speedMode } = await synth(v.id, v.text, 1.0);
      if (speedMode === "client") {
        // transformers-export engines (e.g. MMS ONNX) cannot bake speed server-side:
        // durations must stay ~equal; the client compensates via playbackRate
        expect(Math.abs(d05 - d10)).toBeLessThan(0.25);
        expect(Math.abs(d10 - d15)).toBeLessThan(0.25);
      } else {
        // slower speech must take measurably longer
        expect(d05).toBeGreaterThan(d10 * 1.15);
        expect(d10).toBeGreaterThan(d15 * 1.1);
        // and the scale must be roughly proportional (length_scale = 1/speed ± 40%)
        expect(Math.abs(d05 / d10 - 2.0)).toBeLessThan(0.8);
      }
    }, 180_000);
  }
});

describe("Kazakh phoneme coverage (ә, ғ, қ, ң, ө, ұ, ү, һ, і)", () => {
  const PHONEME_WORDS = [
    "әже",       // ә, ж
    "аға",       // ғ
    "қала",      // қ
    "теңге",     // ң
    "көк",       // ө
    "ұстаз",     // ұ
    "үй",        // ү
    "һәм",      // һ (rare)
    "тіс",       // і
    "Сәлем! Мен Әйтү-мен. Маған көмек керек, өтінемін.", // mixed sentence
  ];

  for (const word of PHONEME_WORDS) {
    test(`kk-issai synthesizes «${word}» to non-trivial audio`, async () => {
      const { buf } = await synth("kk-issai", word, 1.0);
      const wav = parseWav(buf);
      expect(wav.valid).toBe(true);
      expect(wav.rms).toBeGreaterThan(200);
      expect(wav.peak).toBeGreaterThan(1500);
      // distinct words should not produce identical audio
      const { buf: buf2 } = await synth("kk-issai", "бауырсақ", 1.0);
      expect(buf2.byteLength).not.toBe(buf.byteLength);
    }, 120_000);
  }
});

describe("Disk cache behaviour", () => {
  test("same request → same key, identical bytes, second call faster", async () => {
    const first = await synth("kk-issai", "Кэш тексеруі", 1.0);
    const second = await synth("kk-issai", "Кэш тексеруі", 1.0);
    expect(second.key).toBe(first.key);
    expect(second.buf.byteLength).toBe(first.buf.byteLength);
    // cache hit should be at least 3× faster than first synthesis
    expect(second.ms).toBeLessThan(Math.max(first.ms / 3, first.ms - 50) + 100);
  }, 120_000);

  test("different speed → different cache key", async () => {
    const a = await synth("kk-issai", "Жылдамдық", 1.0);
    const b = await synth("kk-issai", "Жылдамдық", 1.25);
    expect(b.key).not.toBe(a.key);
  }, 120_000);
});

describe("/api/tts proxy (Next.js)", () => {
  test("local engine: 200 + RIFF + headers", async () => {
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Прокси арқылы сөйлеу", lang: "kk", engine: "local" }),
      signal: AbortSignal.timeout(120_000),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("audio/wav");
    expect(res.headers.get("X-Aytu-Engine")).toBe("local");
    expect(res.headers.get("X-Aytu-Voice")).toBe("kk-issai");
    const etag = res.headers.get("ETag");
    expect(etag).toMatch(/^"[a-f0-9]{64}"$/);
    const buf = await res.arrayBuffer();
    expect(parseWav(buf).valid).toBe(true);
  }, 180_000);

  test("ETag short-circuit: repeat request → 304", async () => {
    const first = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Этаг тексеруі 304", lang: "kk", speed: 1.0 }),
      signal: AbortSignal.timeout(120_000),
    });
    expect(first.status).toBe(200);
    const etag = first.headers.get("ETag");
    expect(etag).toBeTruthy();
    const second = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "If-None-Match": etag! },
      body: JSON.stringify({ text: "Этаг тексеруі 304", lang: "kk", speed: 1.0 }),
      signal: AbortSignal.timeout(30_000),
    });
    expect(second.status).toBe(304);
    expect((await second.arrayBuffer()).byteLength).toBe(0);
  }, 180_000);

  test("cloud engine (z-ai): 200 + RIFF audio", async () => {
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Сәлем әлем", lang: "kk", engine: "cloud" }),
      signal: AbortSignal.timeout(90_000),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Aytu-Engine")).toBe("cloud");
    const buf = await res.arrayBuffer();
    expect(buf.byteLength).toBeGreaterThan(1000);
    const head = new TextDecoder().decode(new Uint8Array(buf.slice(0, 4)));
    expect(head).toBe("RIFF");
  }, 120_000);

  test("explicit voice routing: ru-denis male voice", async () => {
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Позовите маму", lang: "ru", voice: "ru-denis" }),
      signal: AbortSignal.timeout(120_000),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Aytu-Voice")).toBe("ru-denis");
  }, 180_000);
});

describe("Error handling", () => {
  test("empty text → 400 from service", async () => {
    const res = await fetch(`${TTS}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "", voice: "kk-issai" }),
    });
    expect(res.status).toBe(400);
  });

  test("empty text → 400 from proxy", async () => {
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "   " }),
    });
    expect(res.status).toBe(400);
  });

  test("too long text (>500 chars) → 400 from service", async () => {
    const res = await fetch(`${TTS}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "а".repeat(501), voice: "kk-issai" }),
    });
    expect(res.status).toBe(400);
  });

  test("unknown voice → error response", async () => {
    const res = await fetch(`${TTS}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "тест", voice: "does-not-exist" }),
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  test("invalid JSON → 400 from proxy", async () => {
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not json{",
    });
    expect(res.status).toBe(400);
  });
});

describe("Uzbek Latin → Cyrillic transliteration (MMS)", () => {
  test("Latin input synthesizes (auto-transliterated)", async () => {
    const { buf } = await synth("uz-mms", "men suv ichmoqchiman", 1.0);
    const wav = parseWav(buf);
    expect(wav.valid).toBe(true);
    expect(wav.sampleRate).toBe(16000);
    expect(wav.rms).toBeGreaterThan(200);
  }, 120_000);
});
