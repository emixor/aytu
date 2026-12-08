/**
 * Server-side TTS resolver.
 *
 * Engine chain (per AYTU+ architecture):
 *   1. local  — aytu-tts mini-service on :3031 (Piper kk/ru + MMS uz)
 *   2. cloud  — z-ai-web-dev-sdk TTS (multilingual model; quality for
 *               kk/ru/uz is limited — surfaced honestly in the TTS Lab)
 *   3. browser — Web Speech API on the client (detected client-side)
 *
 * This module is imported only from server code (API routes).
 */

import { createHash } from "node:crypto";

const LOCAL_TTS = process.env.AYTU_TTS_URL || "http://localhost:3031";

export interface LocalVoiceMeta {
  engine: string;
  lang: string;
  name: string;
  gender: string;
  license: string;
  available: boolean;
}

export interface CloudVoiceMeta {
  id: string;
  name: string;
  description: string;
}

export const CLOUD_VOICES: CloudVoiceMeta[] = [
  { id: "tongtong", name: "Tongtong", description: "тёплый, дружелюбный" },
  { id: "chuichui", name: "Chuichui", description: "живой, весёлый" },
  { id: "xiaochen", name: "Xiaochen", description: "спокойный, профессиональный" },
  { id: "kazi", name: "Kazi", description: "чёткий, стандартный" },
  { id: "douji", name: "Douji", description: "естественный" },
  { id: "luodo", name: "Luodo", description: "выразительный" },
];

/** Map language to the default local voice. */
export const LANG_DEFAULT_LOCAL_VOICE: Record<string, string> = {
  kk: "kk-issai",
  ru: "ru-irina",
  uz: "uz-mms",
};

export async function localServiceHealth(timeoutMs = 4000): Promise<boolean> {
  try {
    const res = await fetch(`${LOCAL_TTS}/api/health`, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function listLocalVoices(timeoutMs = 5000): Promise<Record<string, LocalVoiceMeta>> {
  try {
    const res = await fetch(`${LOCAL_TTS}/api/voices`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return {};
    const data = (await res.json()) as { voices?: Record<string, LocalVoiceMeta> };
    return data.voices ?? {};
  } catch {
    return {};
  }
}

export interface SynthesizeOptions {
  text: string;
  lang?: string; // kk | ru | uz (used to pick default voice)
  voice?: string; // explicit voice id (local: kk-issai|ru-irina|ru-denis|uz-mms, cloud: tongtong|...)
  speed?: number; // 0.5 .. 1.5
  engine?: "auto" | "local" | "cloud";
}

export interface SynthesizeResult {
  ok: boolean;
  buffer?: ArrayBuffer;
  contentType: string;
  engine: "local" | "cloud";
  voice: string;
  key: string; // cache key
  duration?: number;
  error?: string;
}

function cacheKeyOf(text: string, voice: string, speed: number): string {
  // mirrors the python worker hash: sha256(text|voice|speed rounded)
  return createHash("sha256").update(`${text}|${voice}|${Math.round(speed * 100) / 100}`).digest("hex");
}

export async function synthesize(opts: SynthesizeOptions): Promise<SynthesizeResult> {
  const text = opts.text.trim();
  if (!text) return { ok: false, contentType: "application/json", engine: "local", voice: "", key: "", error: "text required" };
  if (text.length > 400) return { ok: false, contentType: "application/json", engine: "local", voice: "", key: "", error: "text too long" };

  const speed = Math.min(1.5, Math.max(0.5, opts.speed ?? 1.0));
  const lang = ["kk", "ru", "uz"].includes(opts.lang ?? "") ? (opts.lang as string) : "kk";
  const engine = opts.engine ?? "auto";

  // Determine target: explicit cloud voice ids route to cloud
  const isCloudVoice = CLOUD_VOICES.some((v) => v.id === opts.voice);
  const wantCloud = engine === "cloud" || isCloudVoice;

  if (!wantCloud) {
    // ---- local engine ----
    const voice = opts.voice || LANG_DEFAULT_LOCAL_VOICE[lang] || "kk-issai";
    try {
      const res = await fetch(`${LOCAL_TTS}/api/synthesize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice, speed }),
        signal: AbortSignal.timeout(90_000),
      });
      if (res.ok) {
        const buffer = await res.arrayBuffer();
        return {
          ok: true,
          buffer,
          contentType: "audio/wav",
          engine: "local",
          voice,
          key: res.headers.get("X-Aytu-Key") || cacheKeyOf(text, voice, speed),
          duration: Number(res.headers.get("X-Aytu-Duration") || 0),
        };
      }
      // service answered with error — surface it but allow cloud fallback in auto mode
      const errText = await res.text().catch(() => "");
      if (engine === "local") {
        return { ok: false, contentType: "application/json", engine: "local", voice, key: "", error: errText || `local tts ${res.status}` };
      }
    } catch {
      if (engine === "local") {
        return { ok: false, contentType: "application/json", engine: "local", voice, key: "", error: "local tts unavailable" };
      }
    }
  }

  // ---- cloud engine (z-ai-web-dev-sdk, server-side only) ----
  try {
    const ZAI = (await import("z-ai-web-dev-sdk")).default;
    const zai = await ZAI.create();
    const cloudVoice = isCloudVoice ? opts.voice! : "tongtong";
    const response = await zai.audio.tts.create({
      input: text,
      voice: cloudVoice,
      speed,
      response_format: "wav",
      stream: false,
    });
    const arrayBuffer = await response.arrayBuffer();
    return {
      ok: true,
      buffer: arrayBuffer,
      contentType: "audio/wav",
      engine: "cloud",
      voice: cloudVoice,
      key: cacheKeyOf(text, `cloud-${cloudVoice}`, speed),
    };
  } catch (e) {
    return { ok: false, contentType: "application/json", engine: "cloud", voice: "tongtong", key: "", error: `cloud tts failed: ${e}` };
  }
}
