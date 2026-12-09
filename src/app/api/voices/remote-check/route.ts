import { NextRequest, NextResponse } from "next/server";
import { checkRemoteApi } from "@/lib/tts-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/voices/remote-check  { url }
 * Tests a custom / self-hosted aytu-tts-compatible API:
 * reachable + /api/health + /api/voices (count of available voices).
 * Used by the "Test" button next to the custom API URL field.
 */
export async function POST(req: NextRequest) {
  let body: { url?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }
  const url = (body.url ?? "").trim();
  if (!/^https?:\/\/.+/i.test(url)) {
    return NextResponse.json({ ok: false, error: "url must start with http:// or https://" }, { status: 400 });
  }
  const result = await checkRemoteApi(url);
  return NextResponse.json(result, { status: 200 });
}
