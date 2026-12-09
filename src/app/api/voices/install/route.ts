import { NextRequest, NextResponse } from "next/server";
import { LOCAL_TTS } from "@/lib/tts-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/voices/install
 * Proxy to the aytu-tts voice manager.
 * Body:
 *   {id: "kk-issai"}                     — install one manifest voice
 *   {ids: ["kk-issai", "kk-mms", ...]}   — install several
 *   {url, name, lang, engine, gender?}   — install a custom voice from a URL
 *     url: direct https link to an .onnx file
 *     engine: "piper" (needs sibling `<url>.json` config) or "mms"
 *     (needs sibling `<base>-tokens.txt` or `vocab.json` in the same folder)
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }
  try {
    const res = await fetch(`${LOCAL_TTS}/api/models/install`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (e) {
    return NextResponse.json({ ok: false, error: `tts service unreachable: ${e}` }, { status: 502 });
  }
}
