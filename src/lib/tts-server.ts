/**
 * Server-side TTS resolver.
 *
 * Engine chain (per AYTU+ architecture):
 *   1. local  — aytu-tts mini-service on :3031 (Piper kk/ru + MMS uz)
 *   2. cloud providers — cartesia (ru/en), deepgram (en), gtranslate (ru/en)
 *               via src/lib/tts-providers.ts (keyed, cloud-free for gtranslate)
 *   3. cloud  — z-ai-web-dev-sdk TTS (multilingual model; quality for
 *               kk/ru/uz is limited — surfaced honestly in the TTS Lab)
 *   4. browser — Web Speech API on the client (detected client-side)
 *
 * This module is imported only from server code (API routes).
 */

import { createHash } from "node:crypto";
import {
  providersForLang,
  synthesizeWithProvider,
  type ProviderId,
} from "./tts-providers";

export const LOCAL_TTS = process.env.AYTU_TTS_URL || "http://localhost:3031";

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
  lang?: string; // kk | ru | uz | en (used to pick default voice / provider)
  voice?: string; // explicit voice id (local: kk-issai|ru-irina|ru-denis|kk-raya|ru-dmitri|uz-mms, cloud: tongtong|..., providers: skylar|daniel|andromeda|asteria|ru|en)
  speed?: number; // 0.5 .. 1.5
  engine?: "auto" | "local" | "cloud" | ProviderId;
}

export interface SynthesizeResult {
  ok: boolean;
  buffer?: ArrayBuffer;
  contentType: string;
  engine: "local" | "cloud" | ProviderId;
  voice: string;
  key: string; // cache key
  duration?: number;
  /** "client" when the engine cannot bake speed server-side (compensate with playbackRate) */
  speedMode?: "server" | "client";
  /** set when the local voice is missing and an automatic background download started */
  downloading?: { downloadId: string; voice: string; percent: number };
  error?: string;
}

/** Provider engine ids that can appear in the chain. */
const PROVIDER_IDS: ProviderId[] = ["cartesia", "deepgram", "gtranslate"];

/**
 * Ordered engine attempt list.
 *   "local"   → ["local"]
 *   "cloud"   → ["cloud"]
 *   provider  → [named, "local", ...other providers for lang, "cloud"]
 *   "auto"    → ["local", ...providers for lang, "cloud"]
 * Deduped, order preserved. Unknown engines fall back to the "auto" shape.
 */
export function engineChain(engine: string, lang: string): string[] {
  const l = String(lang ?? "").toLowerCase();
  const providerIds = providersForLang(l).map((p) => p.id as string);
  let chain: string[];
  if (engine === "local" || engine === "cloud") {
    chain = [engine];
  } else if ((PROVIDER_IDS as string[]).includes(engine)) {
    chain = [engine, "local", ...providerIds.filter((p) => p !== engine), "cloud"];
  } else {
    // "auto" (default) and any unrecognized value
    chain = ["local", ...providerIds, "cloud"];
  }
  return [...new Set(chain)];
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
  // chain: ["local"] | ["cloud"] | [provider, "local", ..., "cloud"] | ["local", ..., "cloud"]
  const chain = isCloudVoice ? ["cloud"] : engineChain(engine, opts.lang ?? lang);

  let failure: SynthesizeResult | null = null;

  for (const attempt of chain) {
    if (attempt === "local") {
      // ---- local engine ----
      const voice = opts.voice || LANG_DEFAULT_LOCAL_VOICE[lang] || "kk-issai";
      try {
        const res = await fetch(`${LOCAL_TTS}/api/synthesize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, voice, speed }),
          signal: AbortSignal.timeout(90_000),
        });
        if (res.status === 202) {
          // voice missing — the mini-service started an automatic background
          // download; fall through to the next engine while it progresses
          const data = (await res.json().catch(() => ({}))) as {
            downloadId?: string;
            percent?: number;
          };
          failure = {
            ok: false,
            contentType: "application/json",
            engine: "local",
            voice,
            key: "",
            downloading: { downloadId: data.downloadId ?? "", voice, percent: data.percent ?? 0 },
            error: `voice "${voice}" missing — auto-download started`,
          };
        } else if (res.ok) {
          const buffer = await res.arrayBuffer();
          return {
            ok: true,
            buffer,
            contentType: "audio/wav",
            engine: "local",
            voice,
            key: res.headers.get("X-Aytu-Key") || cacheKeyOf(text, voice, speed),
            duration: Number(res.headers.get("X-Aytu-Duration") || 0),
            speedMode: res.headers.get("X-Aytu-Speed-Mode") === "client" ? "client" : "server",
          };
        } else {
          // service answered with error — record it and continue the chain
          const errText = await res.text().catch(() => "");
          failure = {
            ok: false,
            contentType: "application/json",
            engine: "local",
            voice,
            key: "",
            error: errText || `local tts ${res.status}`,
          };
        }
      } catch {
        failure = { ok: false, contentType: "application/json", engine: "local", voice, key: "", error: "local tts unavailable" };
      }
      continue;
    }

    if (attempt === "cloud") {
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
        failure = { ok: false, contentType: "application/json", engine: "cloud", voice: "tongtong", key: "", error: `cloud tts failed: ${e}` };
      }
      continue;
    }

    // ---- named cloud provider (cartesia | deepgram | gtranslate) ----
    try {
      const r = await synthesizeWithProvider(attempt as ProviderId, text, {
        lang: opts.lang ?? lang,
        voice: opts.voice,
        speed,
      });
      if (r.buffer.byteLength > 1500) {
        return {
          ok: true,
          buffer: r.buffer,
          contentType: r.contentType,
          engine: r.engine,
          voice: r.voice,
          key: cacheKeyOf(text, `${r.engine}:${r.voice}`, speed),
          duration: r.durationSec,
        };
      }
      failure = { ok: false, contentType: "application/json", engine: r.engine, voice: r.voice, key: "", error: `${attempt} tts returned only ${r.buffer.byteLength} bytes` };
    } catch (e) {
      failure = { ok: false, contentType: "application/json", engine: attempt as ProviderId, voice: opts.voice ?? "", key: "", error: `${attempt} tts failed: ${e}` };
    }
  }

  return failure ?? { ok: false, contentType: "application/json", engine: "local", voice: "", key: "", error: "synthesis failed" };
}
