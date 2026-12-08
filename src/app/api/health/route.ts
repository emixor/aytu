import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { localServiceHealth } from "@/lib/tts-server";

export const dynamic = "force-dynamic";

/** GET /api/health — overall system health (db + tts service) */
export async function GET() {
  let dbOk = false;
  let symbolCount = 0;
  try {
    symbolCount = await db.symbol.count();
    dbOk = true;
  } catch {
    dbOk = false;
  }
  const ttsUp = await localServiceHealth();
  return NextResponse.json({
    ok: dbOk,
    service: "aytu-plus",
    db: dbOk,
    ttsService: ttsUp,
    symbolCount,
    time: new Date().toISOString(),
  });
}
