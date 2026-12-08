import { NextResponse } from "next/server";
import { listLocalVoices, localServiceHealth, CLOUD_VOICES } from "@/lib/tts-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/voices
 * Returns all available TTS options:
 *  - local: piper/mms voices from the aytu-tts service (offline capable)
 *  - cloud: z-ai voices (requires network)
 *  - browser: detected on the client (speechSynthesis), merged there
 */
export async function GET() {
  const [localUp, localVoices] = await Promise.all([localServiceHealth(), listLocalVoices()]);

  return NextResponse.json({
    ok: true,
    localServiceUp: localUp,
    local: localVoices,
    cloud: CLOUD_VOICES,
  });
}
