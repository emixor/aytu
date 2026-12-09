import { NextResponse } from "next/server";
import { engineChain, listLocalVoices, localServiceHealth, CLOUD_VOICES, LOCAL_TTS } from "@/lib/tts-server";
import { PROVIDERS } from "@/lib/tts-providers";

export const dynamic = "force-dynamic";

/**
 * GET /api/voices
 * Returns all available TTS options:
 *  - local: piper/mms voices from the aytu-tts service (offline capable)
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
  const [localUp, localVoices, models, downloads, health] = await Promise.all([
    localServiceHealth(),
    listLocalVoices(),
    mini<{ voices?: unknown[]; custom?: unknown[] }>("/api/models", {}),
    mini<{ active?: unknown; queue?: unknown[]; history?: unknown[] }>("/api/downloads", {}),
    mini<{ deps?: string; depsError?: string }>("/api/health", {}),
  ]);

  return NextResponse.json({
    ok: true,
    localServiceUp: localUp,
    local: localVoices,
    cloud: CLOUD_VOICES,
    engines: PROVIDERS.map((p) => ({
      ...p,
      configured: p.envKey ? Boolean(process.env[p.envKey]) : true,
    })),
    chains: {
      kk: engineChain("auto", "kk"),
      ru: engineChain("auto", "ru"),
      uz: engineChain("auto", "uz"),
      en: engineChain("auto", "en"),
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
