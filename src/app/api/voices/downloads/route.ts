import { NextResponse } from "next/server";
import { LOCAL_TTS } from "@/lib/tts-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/voices/downloads
 * Live download monitor: active (with percent/speed/eta), queue, history.
 */
export async function GET() {
  try {
    const res = await fetch(`${LOCAL_TTS}/api/downloads`, { signal: AbortSignal.timeout(6000) });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.ok ? 200 : 502 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: `tts service unreachable: ${e}` }, { status: 502 });
  }
}
