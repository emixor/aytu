import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * Communication passport (printable/QR card for schools, clinics, police).
 *   GET /api/passport — the passport subset of the profile + stats summary
 *   PUT /api/passport — update passport fields
 *
 * Privacy: the parent decides what is shared. No diagnosis field exists
 * by design; notes describe HOW to communicate, not what the child has.
 */

async function getOrCreateProfile() {
  let profile = await db.profile.findFirst();
  if (!profile) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let shareCode = "";
    for (let i = 0; i < 6; i++) shareCode += chars[Math.floor(Math.random() * chars.length)];
    profile = await db.profile.create({ data: { childName: "Айсұлу", avatar: "🧒", language: "kk", shareCode } });
  }
  return profile;
}

export async function GET() {
  const profile = await getOrCreateProfile();
  const [words, phrases] = await Promise.all([
    db.usageEvent.count({ where: { type: "word" } }),
    db.usageEvent.count({ where: { type: { in: ["phrase", "quick_phrase", "keyboard"] } } }),
  ]);
  return NextResponse.json({
    ok: true,
    passport: {
      childName: profile.childName,
      avatar: profile.avatar,
      language: profile.language,
      noteKk: profile.passportNoteKk,
      noteRu: profile.passportNoteRu,
      noteUz: profile.passportNoteUz,
      emergencyContactName: profile.emergencyContactName,
      emergencyContactPhone: profile.emergencyContactPhone,
      // usage summary for the card ("communicates actively")
      stats: { words, phrases, total: words + phrases },
      shareCode: profile.shareCode,
    },
  });
}

const putSchema = z.object({
  noteKk: z.string().max(400).nullable().optional(),
  noteRu: z.string().max(400).nullable().optional(),
  noteUz: z.string().max(400).nullable().optional(),
  emergencyContactName: z.string().max(60).nullable().optional(),
  emergencyContactPhone: z.string().max(30).nullable().optional(),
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
  const profile = await getOrCreateProfile();
  const { noteKk, noteRu, noteUz, emergencyContactName, emergencyContactPhone } = parsed.data;
  const updated = await db.profile.update({
    where: { id: profile.id },
    data: {
      ...(noteKk !== undefined ? { passportNoteKk: noteKk } : {}),
      ...(noteRu !== undefined ? { passportNoteRu: noteRu } : {}),
      ...(noteUz !== undefined ? { passportNoteUz: noteUz } : {}),
      ...(emergencyContactName !== undefined ? { emergencyContactName } : {}),
      ...(emergencyContactPhone !== undefined ? { emergencyContactPhone } : {}),
    },
  });
  return NextResponse.json({
    ok: true,
    passport: {
      childName: updated.childName,
      noteKk: updated.passportNoteKk,
      noteRu: updated.passportNoteRu,
      noteUz: updated.passportNoteUz,
      emergencyContactName: updated.emergencyContactName,
      emergencyContactPhone: updated.emergencyContactPhone,
    },
  });
}
