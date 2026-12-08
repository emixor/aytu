/**
 * Seed the AYTU+ database with the core vocabulary and quick phrases.
 * Usage: bun scripts/seed.ts [--reset]
 *
 * - --reset wipes symbols/phrases/favorites/usage first (keeps profile)
 * - Idempotent otherwise: upserts by key (stored as cuid, so we track a
 *   stable mapping via the `arasaacId`-like convention: we store key in a
 *   side field... simplest: custom symbols aside, we delete+recreate
 *   built-ins with isCustom=false).
 */

import { PrismaClient } from "@prisma/client";
import { VOCABULARY, QUICK_PHRASES } from "../src/data/vocabulary";
import { readFileSync, existsSync } from "node:fs";

const db = new PrismaClient();

async function main() {
  const reset = process.argv.includes("--reset");

  if (reset) {
    await db.usageEvent.deleteMany();
    await db.favorite.deleteMany();
    await db.symbol.deleteMany();
    await db.phrase.deleteMany();
    console.log("reset: cleared symbols, phrases, favorites, usage");
  }

  // --- symbols ---
  // built-in symbols are identified by image path convention /symbols/{key}.png
  const existing = await db.symbol.findMany({ where: { isCustom: false } });
  const existingByKey = new Map(existing.map((s) => [s.image.replace("/symbols/", "").replace(".png", ""), s]));

  let created = 0;
  let updated = 0;
  for (const v of VOCABULARY) {
    const image = `/symbols/${v.key}.png`;
    if (!existsSync(`public${image}`)) {
      console.warn(`  ! missing image for ${v.key}, skipping`);
      continue;
    }
    const data = {
      category: v.category,
      labelKk: v.labelKk,
      labelRu: v.labelRu,
      labelUz: v.labelUz,
      speakKk: v.speakKk,
      speakRu: v.speakRu,
      speakUz: v.speakUz,
      image,
      isCustom: false,
      isQuick: v.isQuick ?? false,
      sortOrder: v.sortOrder ?? 100,
      active: true,
    };
    const ex = existingByKey.get(v.key);
    if (ex) {
      await db.symbol.update({ where: { id: ex.id }, data });
      updated++;
    } else {
      await db.symbol.create({ data });
      created++;
    }
  }
  console.log(`symbols: ${created} created, ${updated} updated`);

  // --- quick phrases ---
  const phrases = await db.phrase.findMany({ where: { isQuick: true } });
  const phraseByKey = new Map(phrases.map((p) => [p.name, p]));
  let pc = 0;
  for (const qp of QUICK_PHRASES) {
    const data = {
      name: qp.name,
      symbolIds: "[]",
      textKk: qp.kk,
      textRu: qp.ru,
      textUz: qp.uz,
      isQuick: true,
      sortOrder: qp.sortOrder,
    };
    const ex = phraseByKey.get(qp.name);
    if (ex) {
      await db.phrase.update({ where: { id: ex.id }, data });
    } else {
      await db.phrase.create({ data });
      pc++;
    }
  }
  console.log(`quick phrases: ${pc} created, ${QUICK_PHRASES.length - pc} updated`);

  // --- default profile ---
  const profileCount = await db.profile.count();
  if (profileCount === 0) {
    await db.profile.create({
      data: {
        childName: "Айсұлу",
        avatar: "🧒",
        language: "kk",
        voiceEngine: "auto",
        voiceId: "",
        speed: 1.0,
        shareCode: makeShareCode(),
      },
    });
    console.log("profile: created default");
  }

  const total = await db.symbol.count();
  console.log(`total symbols in db: ${total}`);
}

function makeShareCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
