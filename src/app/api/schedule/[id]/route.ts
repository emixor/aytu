import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/schedule/[id] — toggle done / edit titles / link a symbol.
 */
const patchSchema = z.object({
  done: z.boolean().optional(),
  titleKk: z.string().trim().min(1).max(60).optional(),
  titleRu: z.string().trim().min(1).max(60).optional(),
  titleUz: z.string().trim().min(1).max(60).optional(),
  symbolId: z.string().min(1).nullish(),
  image: z.string().max(400).nullish(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const existing = await db.scheduleStep.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });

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

  const step = await db.scheduleStep.update({
    where: { id },
    data: parsed.data,
  });
  return NextResponse.json({ ok: true, step });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const existing = await db.scheduleStep.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  await db.scheduleStep.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
