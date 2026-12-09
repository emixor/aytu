import { NextResponse } from "next/server";
import { engineChain, listLocalVoices, localServiceHealth, CLOUD_VOICES, LOCAL_TTS, remoteTtsBase } from "@/lib/tts-server";
import { PROVIDERS } from "@/lib/tts-providers";
import { listNodeVoices, nodeEngineAvailable } from "@/lib/tts-node";

export const dynamic = "force-dynamic";

/**
 * GET /api/voices
 * Returns all available TTS options:
 *  - local: piper/mms voices from the aytu-tts service (offline capable)
 *  - node: in-process Python-free MMS voices (onnxruntime-web)
 *  - remote: custom / self-hosted aytu-tts-compatible API (profile + env)
 *  - cloud: z-ai voices (requires network)
 *  - engines: external cloud providers (cartesia/deepgram/gtranslate) with
 *    their voices, langs and whether their API key is configured
 *  - chains: resolved auto-mode engine chain per language
 *  - models: voice-manager manifest + live install state (installed/missing/
 *    downloading) + sha256-verified flags
 *  - downloads: active/queued/history download records with live progress
 *  - deps: python deps state of the mini-service (self-healing indicator)
 */

async function mini<T>(path: string, fallback: T, timeoutMs = 6000): Promise<T> {
  try {
    const res = await fetch(`${LOCAL_TTS}${path}`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export async function GET() {
  const [localUp, localVoices, models, downloads, health, nodeAvailable, customUrl] = await Promise.all([
    localServiceHealth(),
    listLocalVoices(),
    mini<{ voices?: unknown[]; custom?: unknown[] }>("/api/models", {}),
    mini<{ active?: unknown; queue?: unknown[]; history?: unknown[] }>("/api/downloads", {}),
    mini<{ deps?: string; depsError?: string }>("/api/health", {}),
    nodeEngineAvailable(),
    (async () => {
      try {
        const { db } = await import("@/lib/db");
        const profile = await db.profile.findFirst();
        return profile?.customTtsUrl ?? "";
      } catch {
        return "";
      }
    })(),
  ]);

  const remoteUrl = customUrl || remoteTtsBase();
  const hasRemote = Boolean(remoteUrl);

  return NextResponse.json({
    ok: true,
    localServiceUp: localUp,
    local: localVoices,
    // Python-free in-process engine (MMS kk/uz via onnxruntime-web wasm)
    node: {
      available: nodeAvailable,
      voices: listNodeVoices(),
    },
    // custom / self-hosted aytu-tts-compatible API
    remote: {
      url: remoteUrl,
      source: customUrl ? "profile" : remoteTtsBase() ? "env" : null,
    },
    cloud: CLOUD_VOICES,
    engines: PROVIDERS.map((p) => ({
      ...p,
      configured: p.envKey ? Boolean(process.env[p.envKey]) : true,
    })),
    chains: {
      kk: engineChain("auto", "kk", hasRemote),
      ru: engineChain("auto", "ru", hasRemote),
      uz: engineChain("auto", "uz", hasRemote),
      en: engineChain("auto", "en", hasRemote),
    },
    // voice manager (self-healing model downloads)
    models: models.voices ?? [],
    custom: models.custom ?? [],
    downloads: {
      active: downloads.active ?? null,
      queue: downloads.queue ?? [],
      history: downloads.history ?? [],
    },
    deps: {
      deps: health.deps ?? "unknown",
      error: health.depsError ?? null,
    },
  });
}
