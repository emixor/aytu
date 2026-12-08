import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/symbols/[id] — update a symbol (custom or built-in label tweaks).
 * DELETE /api/symbols/[id] — deactivate/delete a custom symbol.
 */

const patchSchema = z.object({
  labelKk: z.string().min(1).max(64).optional(),
  labelRu: z.string().min(1).max(64).optional(),
  labelUz: z.string().min(1).max(64).optional(),
  speakKk: z.string().max(200).optional(),
  speakRu: z.string().max(200).optional(),
  speakUz: z.string().max(200).optional(),
  category: z.string().min(1).max(32).optional(),
  isQuick: z.boolean().optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "validation failed" }, { status: 400 });
  }
  const existing = await db.symbol.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  }
  const symbol = await db.symbol.update({ where: { id }, data: parsed.data });
  return NextResponse.json({ ok: true, symbol });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const existing = await db.symbol.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  }
  if (existing.isCustom) {
    // custom symbols are fully removed
    await db.symbol.delete({ where: { id } });
  } else {
    // built-ins are deactivated (hidden) so seeds stay intact
    await db.symbol.update({ where: { id }, data: { active: false } });
  }
  return NextResponse.json({ ok: true });
}
