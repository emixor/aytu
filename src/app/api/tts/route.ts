import { NextRequest, NextResponse } from "next/server";
import { synthesize } from "@/lib/tts-server";

export const dynamic = "force-dynamic";
// Model auto-downloads (cold start on serverless) can take a while.
export const maxDuration = 60;

/** Accepted engine values (validated; anything else → 400). */
const ENGINES = ["auto", "local", "node", "remote", "cloud", "cartesia", "deepgram", "gtranslate"] as const;
type EngineValue = (typeof ENGINES)[number];

/**
 * POST /api/tts  — body: { text, lang?, voice?, speed?, engine? } -> audio/wav
 * GET  /api/tts  — same params as query string (cacheable: identical requests
 *                  return immutable audio with a stable ETag, so browsers and
 *                  the service worker reuse them offline).
 *
 * Engine chain: local piper/mms (default) -> node (in-process, no Python) ->
 * remote (custom/self-hosted API) -> cloud providers (cartesia / deepgram /
 * gtranslate) -> cloud (z-ai) fallback in auto mode.
 */
async function handle(params: {
  text: string;
  lang?: string;
  voice?: string;
  speed?: number;
  engine: EngineValue;
  remoteUrl?: string;
  ifNoneMatch?: string | null;
}) {
  const text = params.text.trim();
  if (!text) {
    return NextResponse.json({ ok: false, error: "text is required" }, { status: 400 });
  }

  // Custom/self-hosted TTS API: request override -> profile -> env default
  let remoteBase = (params.remoteUrl || "").trim();
  if (!remoteBase) {
    try {
      const { db } = await import("@/lib/db");
      const profile = await db.profile.findFirst();
      if (profile?.customTtsUrl) remoteBase = profile.customTtsUrl;
    } catch {
      /* db unavailable — env default below */
    }
  }
  if (!remoteBase) remoteBase = process.env.AYTU_REMOTE_TTS_URL || "";

  const result = await synthesize({
    text,
    lang: params.lang,
    voice: params.voice,
    speed: typeof params.speed === "number" ? params.speed : undefined,
    engine: params.engine,
    remoteBase: remoteBase || undefined,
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
  if (params.ifNoneMatch === etag) {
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
      // a background voice download may have started while a fallback engine
      // served this request — surface it so the UI can show progress
      ...(result.downloading ? { "X-Aytu-Downloading": result.downloading.downloadId } : {}),
    },
  });
}

export async function POST(req: NextRequest) {
  let body: {
    text?: string;
    lang?: string;
    voice?: string;
    speed?: number;
    engine?: string;
    remoteUrl?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }

  if (body.engine !== undefined && !(ENGINES as readonly string[]).includes(body.engine)) {
    return NextResponse.json({ ok: false, error: "unknown engine" }, { status: 400 });
  }

  return handle({
    text: (body.text ?? "").toString(),
    lang: body.lang,
    voice: body.voice,
    speed: typeof body.speed === "number" ? body.speed : undefined,
    engine: (body.engine === undefined ? "auto" : body.engine) as EngineValue,
    remoteUrl: body.remoteUrl,
    ifNoneMatch: req.headers.get("if-none-match"),
  });
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const engineParam = q.get("engine") ?? "auto";
  if (!(ENGINES as readonly string[]).includes(engineParam)) {
    return NextResponse.json({ ok: false, error: "unknown engine" }, { status: 400 });
  }
  const speedParam = parseFloat(q.get("speed") ?? "");
  return handle({
    text: q.get("text") ?? "",
    lang: q.get("lang") ?? undefined,
    voice: q.get("voice") ?? undefined,
    speed: Number.isFinite(speedParam) ? speedParam : undefined,
    engine: engineParam as EngineValue,
    remoteUrl: q.get("remoteUrl") ?? undefined,
    ifNoneMatch: req.headers.get("if-none-match"),
  });
}
