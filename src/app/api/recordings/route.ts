import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * Family voice recordings ("Ана дауысы").
 *   GET    /api/recordings            — list all (optional ?symbolId=)
 *   POST   /api/recordings            — create { label, text, lang, recordedBy, audio, durationMs, symbolId? }
 *   DELETE /api/recordings?id=…       — delete one
 *   DELETE /api/recordings?symbolId=… — delete all recordings of a symbol
 *
 * Audio arrives as a data: URL (base64 webm/opus from MediaRecorder).
 * Clips are capped at ~600 KB to keep SQLite lean.
 */

const MAX_AUDIO_BYTES = 600_000;

export async function GET(req: NextRequest) {
  const symbolId = req.nextUrl.searchParams.get("symbolId");
  const recordings = await db.recording.findMany({
    where: symbolId ? { symbolId } : undefined,
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({
    ok: true,
    recordings: recordings.map((r) => ({
      id: r.id,
      symbolId: r.symbolId,
      label: r.label,
      text: r.text,
      lang: r.lang,
      recordedBy: r.recordedBy,
      durationMs: r.durationMs,
      createdAt: r.createdAt,
    })),
  });
}

const postSchema = z.object({
  label: z.string().trim().min(1).max(80),
  text: z.string().trim().min(1).max(200),
  lang: z.enum(["kk", "ru", "uz"]).default("kk"),
  recordedBy: z.string().trim().min(1).max(40).default("Ана"),
  symbolId: z.string().min(1).nullish(),
  durationMs: z.number().int().min(0).max(60_000).default(0),
  audio: z
    .string()
    .startsWith("data:audio/")
    .max(MAX_AUDIO_BYTES + 128, "audio clip too large (max ~600 KB)"),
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
    return NextResponse.json(
      { ok: false, error: "validation failed", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }
  const { label, text, lang, recordedBy, symbolId, durationMs, audio } = parsed.data;

  // verify symbol exists when attached
  if (symbolId) {
    const sym = await db.symbol.findUnique({ where: { id: symbolId } });
    if (!sym) return NextResponse.json({ ok: false, error: "symbol not found" }, { status: 404 });
  }

  // one recording per symbol per person — replace the previous one
  if (symbolId) {
    await db.recording.deleteMany({ where: { symbolId, recordedBy } });
  }

  const recording = await db.recording.create({
    data: { label, text, lang, recordedBy, symbolId: symbolId ?? null, durationMs, audio },
  });
  return NextResponse.json({
    ok: true,
    recording: {
      id: recording.id,
      symbolId: recording.symbolId,
      label: recording.label,
      text: recording.text,
      lang: recording.lang,
      recordedBy: recording.recordedBy,
      durationMs: recording.durationMs,
      createdAt: recording.createdAt,
    },
  });
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const symbolId = req.nextUrl.searchParams.get("symbolId");
  if (id) {
    const existing = await db.recording.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
    await db.recording.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  }
  if (symbolId) {
    await db.recording.deleteMany({ where: { symbolId } });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ ok: false, error: "id or symbolId required" }, { status: 400 });
}
