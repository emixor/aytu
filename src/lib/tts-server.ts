/**
 * Server-side TTS resolver.
 *
 * Engine chain (per AYTU+ architecture):
 *   1. local  — aytu-tts mini-service on :3031 (Piper kk/ru + MMS uz)
 *   1b. node  — in-process MMS synthesis via onnxruntime-web (NO Python —
 *               keeps local voices alive on Vercel / wiped-venv sandboxes)
 *   1c. remote— a remote aytu-tts-compatible API (self-hosted device API or
 *               the Render-hosted voice service), URL from profile/env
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
import {
  listNodeVoices,
  nodeEngineAvailable,
  synthesizeWithNode,
} from "./tts-node";

// cached availability probe (native/wasm import attempt) — avoids wasteful
// model work when the runtime is disabled or missing
let nodeAvailableCache: boolean | null = null;
async function nodeReady(): Promise<boolean> {
  if (nodeAvailableCache === null) nodeAvailableCache = await nodeEngineAvailable();
  return nodeAvailableCache;
}

export const LOCAL_TTS = process.env.AYTU_TTS_URL || "http://localhost:3031";

/** Deploy-wide default remote TTS API (e.g. the Render-hosted voice service). */
export function remoteTtsBase(): string {
  return (process.env.AYTU_REMOTE_TTS_URL || "").replace(/\/+$/, "");
}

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
  engine?: "auto" | "local" | "node" | "remote" | "cloud" | ProviderId;
  /** remote/custom aytu-tts-compatible API base URL (profile.customTtsUrl wins over env) */
  remoteBase?: string;
}

export interface SynthesizeResult {
  ok: boolean;
  buffer?: ArrayBuffer;
  contentType: string;
  engine: "local" | "node" | "remote" | "cloud" | ProviderId;
  voice: string;
  key: string; // cache key
  duration?: number;
  /** "client" when the engine cannot bake speed server-side (compensate with playbackRate) */
  speedMode?: "server" | "client";
  /** set when the local voice is missing and an automatic background download started */
  downloading?: { downloadId: string; voice: string; percent: number };
  error?: string;
}

/** Default MMS voice for the Python-free Node engine, per language. */
const NODE_DEFAULT_VOICE: Record<string, string> = { kk: "kk-mms", uz: "uz-mms" };

/** Call a remote aytu-tts-compatible API (selfhost device API / Render service). */
export async function synthesizeViaRemote(
  base: string,
  text: string,
  voice: string,
  speed: number,
  timeoutMs = 55_000
): Promise<SynthesizeResult> {
  const url = base.replace(/\/+$/, "");
  try {
    const res = await fetch(`${url}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice, speed }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 202) {
      const data = (await res.json().catch(() => ({}))) as { downloadId?: string; percent?: number };
      return {
        ok: false,
        contentType: "application/json",
        engine: "remote",
        voice,
        key: "",
        downloading: { downloadId: data.downloadId ?? "", voice, percent: data.percent ?? 0 },
        error: `remote voice "${voice}" missing — auto-download started`,
      };
    }
    if (res.ok) {
      const buffer = await res.arrayBuffer();
      return {
        ok: true,
        buffer,
        contentType: res.headers.get("Content-Type") || "audio/wav",
        engine: "remote",
        voice: res.headers.get("X-Aytu-Voice") || voice,
        key: res.headers.get("X-Aytu-Key") || cacheKeyOf(text, `remote:${voice}`, speed),
        duration: Number(res.headers.get("X-Aytu-Duration") || 0),
        speedMode: res.headers.get("X-Aytu-Speed-Mode") === "client" ? "client" : "server",
      };
    }
    const errText = await res.text().catch(() => "");
    return { ok: false, contentType: "application/json", engine: "remote", voice, key: "", error: errText || `remote tts ${res.status}` };
  } catch (e) {
    return { ok: false, contentType: "application/json", engine: "remote", voice, key: "", error: `remote tts unreachable: ${e}` };
  }
}

/** Check a remote/custom aytu-tts API: health + voice count. */
export async function checkRemoteApi(base: string): Promise<{
  ok: boolean;
  reachable: boolean;
  service?: string;
  voiceCount?: number;
  sampleVoice?: string;
  error?: string;
}> {
  const url = base.replace(/\/+$/, "");
  try {
    const health = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(4000) });
    if (!health.ok) return { ok: false, reachable: true, error: `health responded ${health.status}` };
    const h = (await health.json().catch(() => ({}))) as { service?: string };
    let voiceCount: number | undefined;
    let sampleVoice: string | undefined;
    try {
      const vres = await fetch(`${url}/api/voices`, { signal: AbortSignal.timeout(4000) });
      if (vres.ok) {
        const v = (await vres.json()) as { voices?: Record<string, { available?: boolean }> };
        const entries = Object.entries(v.voices ?? {});
        voiceCount = entries.filter(([, m]) => m.available).length;
        sampleVoice = entries.find(([, m]) => m.available)?.[0];
      }
    } catch {
      /* voices listing is optional */
    }
    return { ok: true, reachable: true, service: h.service, voiceCount, sampleVoice };
  } catch (e) {
    return { ok: false, reachable: false, error: `unreachable: ${e}` };
  }
}

/** Provider engine ids that can appear in the chain. */
const PROVIDER_IDS: ProviderId[] = ["cartesia", "deepgram", "gtranslate"];

/**
 * Ordered engine attempt list.
 *   "local"   → ["local"]            (service, then in-process Node MMS)
 *   "node"    → ["node"]
 *   "remote"  → ["remote", "local", ...providers, "cloud"]
 *   "cloud"   → ["cloud"]
 *   provider  → [named, "local", "remote", ...others, "cloud"]
 *   "auto"    → ["local", "remote"?, ...providers for lang, "cloud"]
 * Deduped, order preserved. Unknown engines fall back to the "auto" shape.
 */
export function engineChain(engine: string, lang: string, hasRemote = false): string[] {
  const l = String(lang ?? "").toLowerCase();
  const providerIds = providersForLang(l).map((p) => p.id as string);
  const remote = hasRemote ? ["remote"] : [];
  let chain: string[];
  if (engine === "local" || engine === "node" || engine === "cloud") {
    chain = [engine];
  } else if (engine === "remote") {
    chain = ["remote", "local", ...providerIds, "cloud"];
  } else if ((PROVIDER_IDS as string[]).includes(engine)) {
    chain = [engine, "local", ...remote, ...providerIds.filter((p) => p !== engine), "cloud"];
  } else {
    // "auto" (default) and any unrecognized value
    chain = ["local", ...remote, ...providerIds, "cloud"];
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
  const remoteBase = (opts.remoteBase || "").trim();

  // Determine target: explicit cloud voice ids route to cloud
  const isCloudVoice = CLOUD_VOICES.some((v) => v.id === opts.voice);
  // chain: ["local"] | ["node"] | ["remote", ...] | [provider, ...] | ["local", ..., "cloud"]
  const chain = isCloudVoice ? ["cloud"] : engineChain(engine, opts.lang ?? lang, Boolean(remoteBase));

  let failure: SynthesizeResult | null = null;

  for (const attempt of chain) {
    if (attempt === "node") {
      // ---- in-process Node engine (MMS voices, no Python) ----
      if (!(await nodeReady())) {
        failure = {
          ok: false,
          contentType: "application/json",
          engine: "node",
          voice: opts.voice ?? "",
          key: "",
          error: "node engine unavailable (onnxruntime missing or AYTU_NODE_ENGINE=0)",
        };
        continue;
      }
      const nodeVoice =
        opts.voice && listNodeVoices().some((v) => v.id === opts.voice)
          ? opts.voice
          : NODE_DEFAULT_VOICE[lang];
      if (!nodeVoice) {
        // no MMS voice for this language (e.g. ru/en) — record why, continue chain
        failure = {
          ok: false,
          contentType: "application/json",
          engine: "node",
          voice: opts.voice ?? "",
          key: "",
          error: `node engine: no MMS voice for lang "${lang}"`,
        };
        continue;
      }
      if (nodeVoice) {
        try {
          const r = await synthesizeWithNode(text, nodeVoice, speed);
          return {
            ok: true,
            buffer: r.wav.buffer.slice(r.wav.byteOffset, r.wav.byteOffset + r.wav.byteLength) as ArrayBuffer,
            contentType: "audio/wav",
            engine: "node",
            voice: nodeVoice,
            key: r.key,
            duration: r.duration,
            speedMode: r.speedMode,
          };
        } catch (e) {
          failure = { ok: false, contentType: "application/json", engine: "node", voice: nodeVoice, key: "", error: `node tts: ${e}` };
        }
      }
      continue;
    }

    if (attempt === "remote") {
      // ---- remote aytu-tts-compatible API (selfhost / hosted service) ----
      if (!remoteBase) continue;
      const voice = opts.voice || LANG_DEFAULT_LOCAL_VOICE[lang] || "kk-issai";
      const r = await synthesizeViaRemote(remoteBase, text, voice, speed);
      if (r.ok) return r;
      failure = r;
      continue;
    }

    if (attempt === "local") {
      // ---- local engine: mini-service, then in-process Node MMS ----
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
      // service failed / 202 — try the in-process Node engine (MMS voices,
      // no Python). Keeps "local" working on Vercel and after venv wipes.
      // Skip entirely when the ort runtime is disabled/missing (no wasted
      // model downloads on serverless).
      if (failure && !failure.ok && (await nodeReady())) {
        const nodeVoice =
          listNodeVoices().some((v) => v.id === voice && v.available)
            ? voice
            : NODE_DEFAULT_VOICE[lang];
        if (nodeVoice && listNodeVoices().some((v) => v.id === nodeVoice)) {
          try {
            const r = await synthesizeWithNode(text, nodeVoice, speed);
            const prev = failure; // keep the service failure for diagnostics
            return {
              ok: true,
              buffer: r.wav.buffer.slice(r.wav.byteOffset, r.wav.byteOffset + r.wav.byteLength) as ArrayBuffer,
              contentType: "audio/wav",
              engine: "node",
              voice: nodeVoice,
              key: r.key,
              duration: r.duration,
              speedMode: r.speedMode,
              ...(prev.downloading ? { downloading: prev.downloading } : {}),
            };
          } catch {
            /* node engine also failed — keep the service failure */
          }
        }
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
