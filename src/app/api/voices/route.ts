import { NextResponse } from "next/server";
import { engineChain, listLocalVoices, localServiceHealth, CLOUD_VOICES } from "@/lib/tts-server";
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
 *  - browser: detected on the client (speechSynthesis), merged there
 */
export async function GET() {
  const [localUp, localVoices] = await Promise.all([localServiceHealth(), listLocalVoices()]);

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
  });
}
