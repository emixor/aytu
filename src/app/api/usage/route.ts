import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

const trackSchema = z.object({
  type: z.enum(["word", "phrase", "quick_phrase", "ar_card", "keyboard", "replay", "sos"]),
  symbolId: z.string().optional().nullable(),
  text: z.string().max(500).optional(),
  lang: z.enum(["kk", "ru", "uz"]).default("kk"),
});

/**
 * POST /api/usage — record a communication event (word tap, phrase speak...).
 * Fire-and-forget from the client; failures are soft.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }
  const parsed = trackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "validation failed" }, { status: 400 });
  }
  const d = parsed.data;
  const event = await db.usageEvent.create({
    data: {
      type: d.type,
      symbolId: d.symbolId || null,
      text: d.text || null,
      lang: d.lang,
    },
  });
  return NextResponse.json({ ok: true, event }, { status: 201 });
}
