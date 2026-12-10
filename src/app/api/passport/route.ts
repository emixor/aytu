import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * Communication passport & portfolio (printable / QR-emergency card).
 *   GET /api/passport            — the passport subset of the profile + stats
 *   GET /api/passport?code=CODE  — EMERGENCY VIEW (public, by share code):
 *                                  only the fields a helper needs to help
 *                                  the child ASAP. Parent opt-in data only.
 *   PUT /api/passport            — update passport/portfolio fields
 *
 * Privacy: the parent decides what is shared. Every portfolio field is
 * optional — the portfolio still renders/prints when fields are missing.
 */

const PORTFOLIO_FIELDS = {
  birthDate: true,
  bloodType: true,
  allergies: true,
  medications: true,
  medicalNotes: true,
  doctorName: true,
  doctorPhone: true,
  homeAddress: true,
  schoolName: true,
  parentName: true,
  parentPhone: true,
  insuranceNumber: true,
  emergencyContactName: true,
  emergencyContactPhone: true,
  passportNoteKk: true,
  passportNoteRu: true,
  passportNoteUz: true,
} as const;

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

export async function GET(req: NextRequest) {
  // ---- public emergency view by share code (QR scan) ----
  const code = req.nextUrl.searchParams.get("code");
  if (code) {
    const profile = await db.profile.findFirst({ where: { shareCode: code.trim().toUpperCase() } });
    if (!profile) {
      return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
    }
    const lang = (["kk", "ru", "uz"].includes(req.nextUrl.searchParams.get("lang") ?? "")
      ? req.nextUrl.searchParams.get("lang")
      : "kk") as string;
    return NextResponse.json({
      ok: true,
      emergency: {
        childName: profile.childName,
        avatar: profile.avatar,
        language: profile.language,
        note:
          (lang === "kk" ? profile.passportNoteKk : lang === "ru" ? profile.passportNoteRu : profile.passportNoteUz) ??
          profile.passportNoteKk ??
          profile.passportNoteRu ??
          profile.passportNoteUz ??
          "",
        birthDate: profile.birthDate,
        bloodType: profile.bloodType,
        allergies: profile.allergies,
        medications: profile.medications,
        medicalNotes: profile.medicalNotes,
        doctorName: profile.doctorName,
        doctorPhone: profile.doctorPhone,
        homeAddress: profile.homeAddress,
        emergencyContactName: profile.emergencyContactName,
        emergencyContactPhone: profile.emergencyContactPhone,
        parentName: profile.parentName,
        parentPhone: profile.parentPhone,
        insuranceNumber: profile.insuranceNumber,
      },
    });
  }

  const profile = await getOrCreateProfile();
  const [words, phrases] = await Promise.all([
    db.usageEvent.count({ where: { type: "word" } }),
    db.usageEvent.count({ where: { type: { in: ["phrase", "quick_phrase", "keyboard"] } } }),
  ]);
  const topSymbols = await db.usageEvent.groupBy({
    by: ["symbolId"],
    _count: { symbolId: true },
    orderBy: { _count: { symbolId: "desc" } },
    take: 8,
    where: { symbolId: { not: null }, type: "word" },
  });
  const symbolIds = topSymbols.map((w) => w.symbolId).filter(Boolean) as string[];
  const symbols = symbolIds.length ? await db.symbol.findMany({ where: { id: { in: symbolIds } } }) : [];
  const symbolById = new Map(symbols.map((s) => [s.id, s]));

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
      ...Object.fromEntries(Object.keys(PORTFOLIO_FIELDS).map((k) => [k, (profile as Record<string, unknown>)[k]])),
      // usage summary for the card ("communicates actively")
      stats: { words, phrases, total: words + phrases },
      shareCode: profile.shareCode,
      topWords: topSymbols.map((w) => {
        const s = symbolById.get(w.symbolId!);
        return {
          label: s ? (s.labelKk || s.labelRu || s.labelUz) : "",
          image: s?.image ?? "",
          count: w._count.symbolId,
        };
      }),
    },
  });
}

const putSchema = z.object({
  noteKk: z.string().max(400).nullable().optional(),
  noteRu: z.string().max(400).nullable().optional(),
  noteUz: z.string().max(400).nullable().optional(),
  emergencyContactName: z.string().max(60).nullable().optional(),
  emergencyContactPhone: z.string().max(30).nullable().optional(),
  birthDate: z.string().max(30).nullable().optional(),
  bloodType: z.string().max(10).nullable().optional(),
  allergies: z.string().max(400).nullable().optional(),
  medications: z.string().max(400).nullable().optional(),
  medicalNotes: z.string().max(600).nullable().optional(),
  doctorName: z.string().max(80).nullable().optional(),
  doctorPhone: z.string().max(30).nullable().optional(),
  homeAddress: z.string().max(200).nullable().optional(),
  schoolName: z.string().max(120).nullable().optional(),
  parentName: z.string().max(80).nullable().optional(),
  parentPhone: z.string().max(30).nullable().optional(),
  insuranceNumber: z.string().max(40).nullable().optional(),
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
  const d = parsed.data;
  const fieldMap: Record<string, string> = {
    noteKk: "passportNoteKk",
    noteRu: "passportNoteRu",
    noteUz: "passportNoteUz",
  };
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) {
    if (v !== undefined) data[fieldMap[k] ?? k] = v;
  }
  const updated = await db.profile.update({ where: { id: profile.id }, data });
  return NextResponse.json({
    ok: true,
    passport: {
      childName: updated.childName,
      ...Object.fromEntries(Object.keys(PORTFOLIO_FIELDS).map((k) => [k, (updated as Record<string, unknown>)[k]])),
    },
  });
}
