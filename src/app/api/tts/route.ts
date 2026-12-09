import { NextRequest, NextResponse } from "next/server";
import { synthesize } from "@/lib/tts-server";

export const dynamic = "force-dynamic";

/** Accepted engine values (validated; anything else → 400). */
const ENGINES = ["auto", "local", "cloud", "cartesia", "deepgram", "gtranslate"] as const;
type EngineValue = (typeof ENGINES)[number];

/**
 * POST /api/tts
 * Body: { text, lang?, voice?, speed?, engine? } -> audio/wav
 *
 * Engine chain: local piper/mms (default) -> cloud providers (cartesia /
 * deepgram / gtranslate) -> cloud (z-ai) fallback in auto mode.
 * Responses are immutable-cacheable: identical (text|voice|speed) returns the
 * same audio, so the browser can reuse without a roundtrip (ETag aware).
 */
export async function POST(req: NextRequest) {
  let body: {
    text?: string;
    lang?: string;
    voice?: string;
    speed?: number;
    engine?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }

  const text = (body.text ?? "").toString().trim();
  if (!text) {
    return NextResponse.json({ ok: false, error: "text is required" }, { status: 400 });
  }

  if (body.engine !== undefined && !(ENGINES as readonly string[]).includes(body.engine)) {
    return NextResponse.json({ ok: false, error: "unknown engine" }, { status: 400 });
  }
  const engine = (body.engine === undefined ? "auto" : body.engine) as EngineValue;

  const result = await synthesize({
    text,
    lang: body.lang,
    voice: body.voice,
    speed: typeof body.speed === "number" ? body.speed : undefined,
    engine,
  });

  if (!result.ok || !result.buffer) {
    return NextResponse.json(
      {
        ok: false,
        error: result.error || "synthesis failed",
        engine: result.engine,
        downloading: result.downloading,
      },
      {
        status: 502,
        headers: result.downloading ? { "X-Aytu-Downloading": result.downloading.downloadId } : undefined,
      }
    );
  }

  // ETag lets repeat requests short-circuit with 304
  const etag = `"${result.key}"`;
  if (req.headers.get("if-none-match") === etag) {
    return new NextResponse(null, { status: 304, headers: { ETag: etag } });
  }

  return new NextResponse(result.buffer, {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      "Content-Length": String(result.buffer.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      ETag: etag,
      "X-Aytu-Engine": result.engine,
      "X-Aytu-Voice": result.voice,
      "X-Aytu-Duration": String(result.duration ?? ""),
      "X-Aytu-Speed-Mode": result.speedMode ?? "server",
    },
  });
}
