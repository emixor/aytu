import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/recordings/audio?id=… — stream one recorded clip (webm/opus)
 * so the client can cache object URLs without shipping base64 in lists.
 */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "id required" }, { status: 400 });

  const rec = await db.recording.findUnique({ where: { id } });
  if (!rec) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });

  const m = rec.audio.match(/^data:(audio\/[\w.+-]+);base64,([\s\S]*)$/);
  if (!m) return NextResponse.json({ ok: false, error: "bad audio payload" }, { status: 500 });

  const buf = Buffer.from(m[2], "base64");
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": m[1],
      "Content-Length": String(buf.byteLength),
      "Cache-Control": "private, max-age=86400",
    },
  });
}
