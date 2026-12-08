import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * GET /api/favorites — the child's favorite symbols (one-tap row)
 * PUT /api/favorites { symbolIds: string[] } — replace the set
 */

export async function GET() {
  const favorites = await db.favorite.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return NextResponse.json({ ok: true, favorites });
}

const putSchema = z.object({
  symbolIds: z.array(z.string().min(1)).max(24),
});

export async function PUT(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }
  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "validation failed" }, { status: 400 });
  }
  // verify symbols exist
  const symbols = await db.symbol.findMany({ where: { id: { in: parsed.data.symbolIds } } });
  const valid = new Set(symbols.map((s) => s.id));

  await db.favorite.deleteMany();
  let i = 0;
  for (const id of parsed.data.symbolIds) {
    if (valid.has(id)) {
      await db.favorite.create({ data: { symbolId: id, sortOrder: i++ } });
    }
  }
  const favorites = await db.favorite.findMany({ orderBy: { sortOrder: "asc" } });
  return NextResponse.json({ ok: true, favorites });
}
