/**
 * Server-side cloud TTS providers (additive engine chain for AYTU+).
 *
 * Three providers, layered after the local Piper/MMS mini-service and before
 * the z-ai "cloud" engine:
 *
 *   - cartesia  : Cartesia Sonic (sonic-latest), ru + en, WAV pcm_f32le 44.1kHz.
 *                 Server-side speed IS baked (experimental speed control —
 *                 probed live: "speed":{"rate":1/speed} is accepted, HTTP 200).
 *   - deepgram  : DeepGram Aura 2 (andromeda / asteria), en only, MP3.
 *                 No server-side speed control.
 *   - gtranslate: Google translate_tts (unofficial, keyless), ru + en, MP3
 *                 24kHz. No speed control. ~200 chars per request, so longer
 *                 texts are split into <=190-char chunks and the MP3 buffers
 *                 are concatenated. Demo fallback only.
 *
 * Keys are read from process.env (CARTESIA_API_KEY / DEEPGRAM_API_KEY);
 * a missing key throws immediately ("not configured") so the caller (engine
 * chain in tts-server) can fall through to the next engine.
 */

export type ProviderId = "cartesia" | "deepgram" | "gtranslate";

export interface ProviderVoice {
  id: string;
  label: string;
  gender: "female" | "male";
}

export interface ProviderMeta {
  id: ProviderId;
  label: string;
  langs: ("kk" | "ru" | "uz" | "en")[];
  kind: "cloud" | "cloud-free";
  envKey?: string;
  voices: ProviderVoice[];
  notes: string;
}

export const PROVIDERS: ProviderMeta[] = [
  {
    id: "cartesia",
    label: "Cartesia Sonic",
    langs: ["ru", "en"],
    kind: "cloud",
    envKey: "CARTESIA_API_KEY",
    voices: [
      { id: "skylar", label: "Skylar — Friendly Guide (en)", gender: "female" },
      { id: "daniel", label: "Daniel — Modern Assistant (en)", gender: "male" },
    ],
    notes:
      "Commercial cloud API (sonic-latest; sonic-2 sunsetted). WAV pcm_f32le 44.1kHz mono; ru + en only (no kk/uz). Speed baked server-side via experimental speed control.",
  },
  {
    id: "deepgram",
    label: "DeepGram Aura 2",
    langs: ["en"],
    kind: "cloud",
    envKey: "DEEPGRAM_API_KEY",
    voices: [
      { id: "andromeda", label: "Aura-2 Andromeda (en)", gender: "female" },
      { id: "asteria", label: "Aura Asteria (en)", gender: "female" },
    ],
    notes: "Commercial cloud API, $200 free credits, English only. MP3 output; no server-side speed control.",
  },
  {
    id: "gtranslate",
    label: "Google TTS (unofficial)",
    langs: ["ru", "en"],
    kind: "cloud-free",
    voices: [
      { id: "ru", label: "Ru voice", gender: "female" },
      { id: "en", label: "En voice", gender: "female" },
    ],
    notes: "Keyless unofficial endpoint — demo fallback only. MP3 24kHz; texts >190 chars are chunked (max 3) and concatenated. No speed control.",
  },
];

/** Engines whose synthesis cannot bake the speed param server-side. */
export const SPEED_UNBAKED_ENGINES: string[] = ["deepgram", "gtranslate"];

/** Ordered provider ids usable for a language (kk/uz → none). */
export function providersForLang(lang: string): ProviderMeta[] {
  const l = String(lang ?? "").toLowerCase();
  const order: Record<string, ProviderId[]> = {
    ru: ["cartesia", "gtranslate"],
    en: ["deepgram", "cartesia", "gtranslate"],
  };
  const ids = order[l] ?? [];
  return ids.map((id) => PROVIDERS.find((p) => p.id === id)!).filter(Boolean);
}

export interface ProviderResult {
  buffer: ArrayBuffer;
  contentType: string;
  engine: ProviderId;
  voice: string;
  durationSec?: number;
}

export async function synthesizeWithProvider(
  id: ProviderId,
  text: string,
  opts: { lang?: string; voice?: string; speed?: number }
): Promise<ProviderResult> {
  if (id === "cartesia") return synthesizeCartesia(text, opts);
  if (id === "deepgram") return synthesizeDeepgram(text, opts);
  if (id === "gtranslate") return synthesizeGtranslate(text, opts);
  throw new Error(`unknown provider: ${id}`);
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

const TIMEOUT_MS = 30_000;

function normalizeLang(lang?: string): string {
  return String(lang ?? "").toLowerCase();
}

function clampProviderSpeed(speed?: number): number {
  const s = typeof speed === "number" && Number.isFinite(speed) ? speed : 1.0;
  return Math.min(2, Math.max(0.5, s));
}

function isMp3Head(buffer: ArrayBuffer): boolean {
  const b = new Uint8Array(buffer, 0, Math.min(3, buffer.byteLength));
  if (b.length < 2) return false;
  if (b[0] === 0xff && (b[1] & 0xf0) === 0xf0) return true; // MPEG frame sync
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return true; // "ID3"
  return false;
}

function isRiff(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 4) return false;
  const b = new Uint8Array(buffer, 0, 4);
  return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46; // "RIFF"
}

/** WAV duration from the RIFF header (handles streamed size 0xFFFFFFFF). */
function wavDurationSec(buffer: ArrayBuffer): number | undefined {
  try {
    if (buffer.byteLength < 44) return undefined;
    const dv = new DataView(buffer);
    if (!isRiff(buffer)) return undefined;
    let offset = 12;
    let sampleRate = 0;
    let bitsPerSample = 16;
    let channels = 1;
    while (offset + 8 <= buffer.byteLength) {
      const id = String.fromCharCode(
        dv.getUint8(offset), dv.getUint8(offset + 1), dv.getUint8(offset + 2), dv.getUint8(offset + 3)
      );
      const size = dv.getUint32(offset + 4, true);
      if (id === "fmt ") {
        channels = dv.getUint16(offset + 10, true) || 1;
        sampleRate = dv.getUint32(offset + 12, true);
        bitsPerSample = dv.getUint16(offset + 22, true) || 16;
      } else if (id === "data") {
        if (!sampleRate) return undefined;
        const dataLen =
          size === 0xffffffff || size === 0
            ? buffer.byteLength - (offset + 8)
            : Math.min(size, buffer.byteLength - (offset + 8));
        return dataLen / (sampleRate * (bitsPerSample / 8) * channels);
      }
      if (size === 0xffffffff) break;
      offset += 8 + size + (size % 2);
    }
  } catch {
    // fall through
  }
  return undefined;
}

function concatBuffers(parts: ArrayBuffer[]): ArrayBuffer {
  const total = parts.reduce((n, p) => n + p.byteLength, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(new Uint8Array(p), at);
    at += p.byteLength;
  }
  return out.buffer;
}

// ---------------------------------------------------------------------------
// Cartesia
// ---------------------------------------------------------------------------

const CARTESIA_VOICE_IDS: Record<string, string> = {
  skylar: "db6b0ed5-d5d3-463d-ae85-518a07d3c2b4", // Skylar - Friendly Guide (female)
  daniel: "47c38ca4-5f35-497b-b1a3-415245fb35e1", // Daniel - Modern Assistant (male)
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function synthesizeCartesia(text: string, opts: { lang?: string; voice?: string; speed?: number }): Promise<ProviderResult> {
  const apiKey = process.env.CARTESIA_API_KEY;
  if (!apiKey) throw new Error("cartesia: not configured (CARTESIA_API_KEY missing)");

  const lang = normalizeLang(opts.lang);
  if (lang !== "ru" && lang !== "en") {
    throw new Error(`cartesia: unsupported language "${lang || "?"}" (ru/en only)`);
  }

  // provider voice id ("skylar"/"daniel") or a raw Cartesia UUID
  const askedVoice = String(opts.voice ?? "").trim();
  let voiceId: string;
  let voiceName: string;
  if (!askedVoice) {
    voiceName = "skylar";
    voiceId = CARTESIA_VOICE_IDS[voiceName];
  } else if (CARTESIA_VOICE_IDS[askedVoice]) {
    voiceName = askedVoice;
    voiceId = CARTESIA_VOICE_IDS[askedVoice];
  } else if (UUID_RE.test(askedVoice)) {
    voiceName = askedVoice;
    voiceId = askedVoice;
  } else {
    throw new Error(`cartesia: unknown voice "${askedVoice}"`);
  }

  const body: Record<string, unknown> = {
    model_id: "sonic-latest",
    language: lang,
    voice: { mode: "id", id: voiceId },
    transcript: text,
    output_format: { container: "wav", sample_rate: 44100, encoding: "pcm_f32le", bit_depth: 32 },
  };
  if (opts.speed !== undefined) {
    // probed live: speed control is accepted (HTTP 200); rate = 1/speed
    const s = clampProviderSpeed(opts.speed);
    body.speed = { rate: 1 / s };
  }

  const res = await fetch("https://api.cartesia.ai/tts/bytes", {
    method: "POST",
    headers: {
      "X-API-Key": apiKey,
      "Content-Type": "application/json",
      "Cartesia-Version": "2025-04-16",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`cartesia: HTTP ${res.status} ${errText.slice(0, 200)}`);
  }
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength <= 1500) throw new Error(`cartesia: suspiciously small audio (${buffer.byteLength} bytes)`);
  if (!isRiff(buffer)) throw new Error("cartesia: expected RIFF/WAV payload");
  return {
    buffer,
    contentType: "audio/wav",
    engine: "cartesia",
    voice: voiceName,
    durationSec: wavDurationSec(buffer),
  };
}

// ---------------------------------------------------------------------------
// DeepGram Aura 2
// ---------------------------------------------------------------------------

const DEEPGRAM_MODELS: Record<string, string> = {
  andromeda: "aura-2-andromeda-en",
  asteria: "aura-asteria-en",
};

async function synthesizeDeepgram(text: string, opts: { lang?: string; voice?: string; speed?: number }): Promise<ProviderResult> {
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) throw new Error("deepgram: not configured (DEEPGRAM_API_KEY missing)");

  const lang = normalizeLang(opts.lang);
  if (lang !== "en") {
    throw new Error(`deepgram: unsupported language "${lang || "?"}" (en only)`);
  }

  const askedVoice = String(opts.voice ?? "").trim();
  const voice = !askedVoice ? "andromeda" : askedVoice;
  const model = DEEPGRAM_MODELS[voice] ?? (Object.values(DEEPGRAM_MODELS).includes(voice) ? voice : undefined);
  if (!model) throw new Error(`deepgram: unknown voice "${askedVoice}"`);

  const res = await fetch(`https://api.deepgram.com/v1/speak?model=${model}`, {
    method: "POST",
    headers: {
      Authorization: `Token ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`deepgram: HTTP ${res.status} ${errText.slice(0, 200)}`);
  }
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength <= 1500) throw new Error(`deepgram: suspiciously small audio (${buffer.byteLength} bytes)`);
  if (!isMp3Head(buffer)) throw new Error("deepgram: expected MP3 payload");
  return {
    buffer,
    contentType: "audio/mpeg",
    engine: "deepgram",
    voice,
    // no server-side speed control and no cheap MP3 duration parse
    durationSec: undefined,
  };
}

// ---------------------------------------------------------------------------
// Google translate_tts (unofficial, keyless)
// ---------------------------------------------------------------------------

const GTRANSLATE_MAX_CHUNK = 190;
const GTRANSLATE_MAX_CHUNKS = 3;

function splitGtranslateChunks(text: string): string[] {
  if (text.length <= GTRANSLATE_MAX_CHUNK) return [text];
  const words = text.split(" ");
  const chunks: string[] = [];
  let cur = "";
  for (const word of words) {
    let piece = word;
    // hard-split pathological single words longer than the limit
    while (piece.length > GTRANSLATE_MAX_CHUNK) {
      if (cur) {
        chunks.push(cur);
        cur = "";
      }
      chunks.push(piece.slice(0, GTRANSLATE_MAX_CHUNK));
      piece = piece.slice(GTRANSLATE_MAX_CHUNK);
    }
    if (!piece) continue;
    const candidate = cur ? `${cur} ${piece}` : piece;
    if (candidate.length <= GTRANSLATE_MAX_CHUNK) {
      cur = candidate;
    } else {
      if (cur) chunks.push(cur);
      cur = piece;
    }
  }
  if (cur) chunks.push(cur);
  if (chunks.length > GTRANSLATE_MAX_CHUNKS) {
    throw new Error(`gtranslate: text too long (${chunks.length} chunks > ${GTRANSLATE_MAX_CHUNKS})`);
  }
  return chunks;
}

async function synthesizeGtranslate(text: string, opts: { lang?: string; voice?: string; speed?: number }): Promise<ProviderResult> {
  // voice id "ru"/"en" selects tl; otherwise fall back to lang
  const askedVoice = String(opts.voice ?? "").trim().toLowerCase();
  const lang = normalizeLang(opts.lang);
  const tl = askedVoice === "ru" || askedVoice === "en" ? askedVoice : lang;
  if (tl !== "ru" && tl !== "en") {
    throw new Error(`gtranslate: unsupported language "${tl || "?"}" (ru/en only)`);
  }

  const chunks = splitGtranslateChunks(text);
  const parts: ArrayBuffer[] = [];
  for (const chunk of chunks) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(chunk)}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`gtranslate: HTTP ${res.status} for chunk ${parts.length + 1}`);
    }
    const buffer = await res.arrayBuffer();
    if (buffer.byteLength <= 500) throw new Error(`gtranslate: suspiciously small chunk (${buffer.byteLength} bytes)`);
    parts.push(buffer);
  }
  const buffer = concatBuffers(parts);
  if (buffer.byteLength <= 1500) throw new Error(`gtranslate: suspiciously small audio (${buffer.byteLength} bytes)`);
  if (!isMp3Head(buffer)) throw new Error("gtranslate: expected MP3 payload");
  return {
    buffer,
    contentType: "audio/mpeg",
    engine: "gtranslate",
    voice: tl,
    durationSec: undefined, // MP3 24kHz; no cheap duration parse
  };
}
