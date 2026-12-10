import { NextRequest, NextResponse } from "next/server";
import { LOCAL_TTS } from "@/lib/tts-server";

export const dynamic = "force-dynamic";

/**
 * GET  /api/voices/downloads/config — live download throttle settings
 *                              (maxConcurrent, rateLimitKBps, autoDownload).
 * POST /api/voices/downloads/config — update them (same body as the service's
 *                              POST /api/downloads/settings; {"reset":true}
 *                              restores env/built-in defaults).
 *
 * These throttle every automatic download (voice models, portable python) so
 * background recovery can never saturate the uplink and crash the site:
 * default profile = 1 lane @ ~2 MB/s ("subtle", no multithreading unless
 * configured). Settings persist to mini-services/aytu-tts/.dl-settings.json.
 */

const FALLBACK = { maxConcurrent: 1, rateLimitKBps: 2048, autoDownload: true };

export async function GET() {
  try {
    const res = await fetch(`${LOCAL_TTS}/api/downloads/settings`, { signal: AbortSignal.timeout(6000) });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.ok ? 200 : 502 });
  } catch (e) {
    // service down — report the defaults the app would use once it is back
    return NextResponse.json({ ok: false, settings: FALLBACK, error: `tts service unreachable: ${e}` }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }
  try {
    const res = await fetch(`${LOCAL_TTS}/api/downloads/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.ok ? 200 : 502 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: `tts service unreachable: ${e}` }, { status: 502 });
  }
}
