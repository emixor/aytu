/**
 * Download ARASAAC pictograms for the AYTU+ vocabulary.
 * Usage: bun scripts/download-symbols.ts
 *
 * - For each vocabulary entry with `arasaacSearch`, searches the ARASAAC API
 *   and downloads the first (most relevant) pictogram at 500px.
 * - Saves to public/symbols/{key}.png
 * - Writes scripts/arasaac-manifest.json with the mapping key -> pictogram id
 *   so re-runs are deterministic.
 */

import { VOCABULARY } from "../src/data/vocabulary";
import { mkdirSync, existsSync, writeFileSync, readFileSync } from "node:fs";

const OUT_DIR = "public/symbols";
const MANIFEST_PATH = "scripts/arasaac-manifest.json";
mkdirSync(OUT_DIR, { recursive: true });

const manifest: Record<string, number> = existsSync(MANIFEST_PATH)
  ? JSON.parse(readFileSync(MANIFEST_PATH, "utf-8"))
  : {};

async function searchArasaac(term: string): Promise<number | null> {
  const url = `https://api.arasaac.org/api/pictograms/en/search/${encodeURIComponent(term)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) return null;
  const list = (await res.json()) as Array<{ _id: number }>;
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[0]._id;
}

async function downloadPictogram(id: number, key: string): Promise<boolean> {
  const url = `https://static.arasaac.org/pictograms/${id}/${id}_500.png`;
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) return false;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 2000) return false; // suspiciously small
  writeFileSync(`${OUT_DIR}/${key}.png`, buf);
  return true;
}

async function main() {
  let ok = 0;
  let failed: string[] = [];
  for (const entry of VOCABULARY) {
    if (!entry.arasaacSearch) continue; // generated symbols handled separately
    const outPath = `${OUT_DIR}/${entry.key}.png`;
    if (existsSync(outPath) && manifest[entry.key]) {
      ok++;
      continue;
    }
    let id = manifest[entry.key];
    if (!id) {
      id = await searchArasaac(entry.arasaacSearch);
      if (!id) {
        console.error(`  ✗ search failed: ${entry.key} (${entry.arasaacSearch})`);
        failed.push(entry.key);
        continue;
      }
    }
    const got = await downloadPictogram(id, entry.key);
    if (got) {
      manifest[entry.key] = id;
      ok++;
      console.log(`  ✓ ${entry.key} -> arasaac #${id}`);
    } else {
      failed.push(entry.key);
      console.error(`  ✗ download failed: ${entry.key} (#${id})`);
    }
    // be polite to the API
    await new Promise((r) => setTimeout(r, 120));
  }
  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
  console.log(`\nDone: ${ok} ok, ${failed.length} failed`);
  if (failed.length) console.log("Failed:", failed.join(", "));
}

main();
