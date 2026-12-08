import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * GET /api/symbols?category=food&includeCustom=1
 * Returns all active symbols ordered by category then sortOrder.
 */
export async function GET(req: NextRequest) {
  const category = req.nextUrl.searchParams.get("category");
  const symbols = await db.symbol.findMany({
    where: {
      active: true,
      ...(category ? { category } : {}),
    },
    orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { labelKk: "asc" }],
    select: {
      id: true,
      category: true,
      labelKk: true,
      labelRu: true,
      labelUz: true,
      speakKk: true,
      speakRu: true,
      speakUz: true,
      image: true,
      isCustom: true,
      isQuick: true,
      sortOrder: true,
    },
  });
  return NextResponse.json({ ok: true, symbols });
}

const createSchema = z.object({
  category: z.string().min(1).max(32),
  labelKk: z.string().min(1).max(64),
  labelRu: z.string().min(1).max(64),
  labelUz: z.string().min(1).max(64),
  speakKk: z.string().max(200).optional(),
  speakRu: z.string().max(200).optional(),
  speakUz: z.string().max(200).optional(),
  image: z.string().startsWith("data:image/").max(2_500_000), // ~1.8MB base64
});

/**
 * POST /api/symbols — create a custom symbol (parent/specialist photo symbols).
 * Body: { category, labelKk, labelRu, labelUz, speakKk?, speakRu?, speakUz?, image: dataURL }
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
    return NextResponse.json(
      { ok: false, error: "validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }
  const d = parsed.data;
  const symbol = await db.symbol.create({
    data: {
      category: d.category,
      labelKk: d.labelKk,
      labelRu: d.labelRu,
      labelUz: d.labelUz,
      speakKk: d.speakKk?.trim() || d.labelKk,
      speakRu: d.speakRu?.trim() || d.labelRu,
      speakUz: d.speakUz?.trim() || d.labelUz,
      image: d.image,
      isCustom: true,
      sortOrder: 50,
    },
  });
  return NextResponse.json({ ok: true, symbol }, { status: 201 });
}
