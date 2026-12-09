import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api — public API entry point: service info + documentation links.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "aytu-plus",
    version: "1.4.0",
    description:
      "AYTU+ — trilingual (kk/ru/uz) AAC communicator. Public REST API: " +
      "speech synthesis (/api/tts), voice model manager (/api/voices*), symbols, " +
      "phrases, schedule, stats and more.",
    docs: "/api/docs",
    openapi: "/api/openapi",
    health: "/api/health",
    tts: {
      example: {
        method: "POST",
        url: "/api/tts",
        body: { text: "Сәлем! Мен су ішкім келеді.", lang: "kk", voice: "kk-issai", speed: 1, engine: "auto" },
        returns: "audio/wav",
      },
      engines: ["local (piper/mms)", "node (in-process, no Python)", "remote (custom/self-hosted)", "cartesia", "deepgram", "gtranslate", "cloud"],
    },
    voiceApi: "https://aytu-tts.onrender.com (standalone /api/synthesize service, all 9 voices)",
    repository: "https://github.com/emixor/aytu",
  });
}
