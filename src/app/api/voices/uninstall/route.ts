import { NextRequest, NextResponse } from "next/server";
import { LOCAL_TTS } from "@/lib/tts-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/voices/uninstall  {id}
 * Removes an installed voice (files + state). Custom voices are deleted
 * entirely; manifest voices return to "missing" (re-installable any time).
 */
export async function POST(req: NextRequest) {
  let body: { id?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }
  try {
    const res = await fetch(`${LOCAL_TTS}/api/models/uninstall`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (e) {
    return NextResponse.json({ ok: false, error: `tts service unreachable: ${e}` }, { status: 502 });
  }
}
