import { NextRequest, NextResponse } from "next/server";
import { synthesize } from "@/lib/tts-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/tts
 * Body: { text, lang?, voice?, speed?, engine? } -> audio/wav
 *
 * Engine chain: local piper/mms (default) -> cloud (z-ai) fallback in auto mode.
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

  const engine = (body.engine === "local" || body.engine === "cloud" ? body.engine : "auto") as
    | "auto"
    | "local"
    | "cloud";

  const result = await synthesize({
    text,
    lang: body.lang,
    voice: body.voice,
    speed: typeof body.speed === "number" ? body.speed : undefined,
    engine,
  });

  if (!result.ok || !result.buffer) {
    return NextResponse.json(
      { ok: false, error: result.error || "synthesis failed", engine: result.engine },
      { status: 502 }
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
    },
  });
}
