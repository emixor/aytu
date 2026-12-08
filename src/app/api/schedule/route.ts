import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * Visual schedule ("Кесте" — Now/Next board).
 *   GET  /api/schedule           — steps ordered
 *   POST /api/schedule           — add step { titleKk, titleRu, titleUz, symbolId?, image?, done? }
 *   PATCH /api/schedule          — reorder/reset { order?: string[], resetDone?: boolean }
 *   DELETE /api/schedule?id=…    — remove a step
 *   DELETE /api/schedule?all=1   — clear the schedule
 */

export async function GET() {
  const steps = await db.scheduleStep.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return NextResponse.json({ ok: true, steps });
}

const postSchema = z.object({
  titleKk: z.string().trim().min(1).max(60),
  titleRu: z.string().trim().min(1).max(60),
  titleUz: z.string().trim().min(1).max(60),
  symbolId: z.string().min(1).nullish(),
  image: z.string().max(400).nullish(),
  done: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "validation failed" }, { status: 400 });
  }
  const { titleKk, titleRu, titleUz, symbolId, image, done } = parsed.data;

  if (symbolId) {
    const sym = await db.symbol.findUnique({ where: { id: symbolId } });
    if (!sym) return NextResponse.json({ ok: false, error: "symbol not found" }, { status: 404 });
  }

  const count = await db.scheduleStep.count();
  const step = await db.scheduleStep.create({
    data: { titleKk, titleRu, titleUz, symbolId: symbolId ?? null, image: image ?? null, done, sortOrder: count },
  });
  return NextResponse.json({ ok: true, step });
}

const patchSchema = z.object({
  order: z.array(z.string().min(1)).max(30).optional(),
  resetDone: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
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

  if (parsed.data.resetDone) {
    await db.scheduleStep.updateMany({ data: { done: false } });
  }
  if (parsed.data.order) {
    const ids = parsed.data.order;
    const steps = await db.scheduleStep.findMany({ where: { id: { in: ids } } });
    const valid = new Set(steps.map((s) => s.id));
    let i = 0;
    for (const id of ids) {
      if (valid.has(id)) {
        await db.scheduleStep.update({ where: { id }, data: { sortOrder: i++ } });
      }
    }
  }
  const steps = await db.scheduleStep.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return NextResponse.json({ ok: true, steps });
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const all = req.nextUrl.searchParams.get("all");
  if (all === "1") {
    await db.scheduleStep.deleteMany();
    return NextResponse.json({ ok: true });
  }
  if (!id) return NextResponse.json({ ok: false, error: "id required" }, { status: 400 });
  const existing = await db.scheduleStep.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  await db.scheduleStep.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
