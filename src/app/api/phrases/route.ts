import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * GET /api/phrases — list phrases (quick first)
 */
export async function GET(req: NextRequest) {
  const onlyQuick = req.nextUrl.searchParams.get("quick") === "1";
  const phrases = await db.phrase.findMany({
    where: onlyQuick ? { isQuick: true } : {},
    orderBy: [{ isQuick: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
  });
  return NextResponse.json({ ok: true, phrases });
}

const createSchema = z.object({
  name: z.string().min(1).max(100),
  symbolIds: z.string().max(4000).optional(),
  textKk: z.string().max(300).optional(),
  textRu: z.string().max(300).optional(),
  textUz: z.string().max(300).optional(),
  isQuick: z.boolean().optional(),
});

/**
 * POST /api/phrases — save a phrase (from the communicator phrase bar).
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "validation failed" }, { status: 400 });
  }
  const phrase = await db.phrase.create({
    data: {
      name: parsed.data.name,
      symbolIds: parsed.data.symbolIds || "[]",
      textKk: parsed.data.textKk || null,
      textRu: parsed.data.textRu || null,
      textUz: parsed.data.textUz || null,
      isQuick: parsed.data.isQuick ?? false,
      sortOrder: 100,
    },
  });
  return NextResponse.json({ ok: true, phrase }, { status: 201 });
}
