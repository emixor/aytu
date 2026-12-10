import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * GET /api/profile — the child profile (single-profile MVP)
 * PUT /api/profile — update settings (name, avatar, language, voice, speed)
 */

async function getOrCreateProfile() {
  let profile = await db.profile.findFirst();
  if (!profile) {
    profile = await db.profile.create({
      data: { childName: "Айсұлу", avatar: "🧒", language: "kk", shareCode: makeShareCode() },
    });
  }
  return profile;
}

export async function GET() {
  const profile = await getOrCreateProfile();
  return NextResponse.json({ ok: true, profile });
}

const updateSchema = z.object({
  childName: z.string().min(1).max(40).optional(),
  avatar: z.string().min(1).max(8).optional(),
  language: z.enum(["kk", "ru", "uz"]).optional(),
  voiceEngine: z.enum(["auto", "local", "node", "remote", "browser", "cloud", "cartesia", "deepgram", "gtranslate"]).optional(),
  voiceId: z.string().max(64).optional(),
  speed: z.number().min(0.5).max(1.5).optional(),
  // custom / self-hosted aytu-tts-compatible API (empty string clears it)
  customTtsUrl: z
    .string()
    .max(200)
    .refine((v) => v === "" || /^https?:\/\/.+/i.test(v), "must be an http(s) URL")
    .optional(),
  isShared: z.boolean().optional(),
  regenerateShareCode: z.boolean().optional(),
  // communication passport
  passportNoteKk: z.string().max(400).nullish(),
  passportNoteRu: z.string().max(400).nullish(),
  passportNoteUz: z.string().max(400).nullish(),
  emergencyContactName: z.string().max(60).nullish(),
  emergencyContactPhone: z.string().max(30).nullish(),
  // accessibility preferences
  highContrast: z.boolean().optional(),
  reducedMotion: z.boolean().optional(),
  gridDensity: z.enum(["auto", "3", "4", "5", "6", "8"]).optional(),
  simpleMode: z.boolean().optional(),
  screenReader: z.boolean().optional(),
  altText: z.boolean().optional(),
  textScale: z.number().min(0.85).max(1.5).optional(),
  uiZoom: z.number().min(0.9).max(1.25).optional(),
  colorBlind: z.enum(["none", "protanopia", "deuteranopia", "tritanopia"]).optional(),
  // portfolio: medical & family info (all optional, parent-controlled)
  birthDate: z.string().max(30).nullish(),
  bloodType: z.string().max(10).nullish(),
  allergies: z.string().max(400).nullish(),
  medications: z.string().max(400).nullish(),
  medicalNotes: z.string().max(600).nullish(),
  doctorName: z.string().max(80).nullish(),
  doctorPhone: z.string().max(30).nullish(),
  homeAddress: z.string().max(200).nullish(),
  schoolName: z.string().max(120).nullish(),
  parentName: z.string().max(80).nullish(),
  parentPhone: z.string().max(30).nullish(),
  insuranceNumber: z.string().max(40).nullish(),
});

export async function PUT(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "validation failed" }, { status: 400 });
  }
  const profile = await getOrCreateProfile();
  const data = { ...parsed.data };
  delete (data as Record<string, unknown>).regenerateShareCode;
  if (parsed.data.regenerateShareCode) {
    (data as Record<string, unknown>).shareCode = makeShareCode();
  }
  const updated = await db.profile.update({ where: { id: profile.id }, data });
  return NextResponse.json({ ok: true, profile: updated });
}

function makeShareCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
