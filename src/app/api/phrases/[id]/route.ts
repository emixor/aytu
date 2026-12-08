import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * DELETE /api/phrases/[id]
 * POST  /api/phrases/[id] { action: "speak" } — increments usage counter
 */

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const existing = await db.phrase.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  }
  await db.phrase.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  if (body?.action === "speak") {
    const phrase = await db.phrase.update({
      where: { id },
      data: { usageCount: { increment: 1 } },
    });
    return NextResponse.json({ ok: true, phrase });
  }
  return NextResponse.json({ ok: false, error: "unknown action" }, { status: 400 });
}
