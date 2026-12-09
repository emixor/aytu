/**
 * Build mini-services/aytu-tts/voices.json — the voice model manifest.
 *
 * The manifest is the single source of truth for the voice manager:
 *   - every voice with id, engine, lang, tier, license, files
 *   - every file with FINAL local path, size, sha256 (integrity) and
 *     ordered download sources (R2 mirror first when --r2-base is given,
 *     HuggingFace as canonical fallback)
 *   - MMS "tokens.txt" files are generated from the repo's vocab.json
 *     (transform: "vocab-to-tokens") unless a direct tokens source exists
 *
 * Sources of truth (queried live):
 *   rhasspy/piper-voices   (kk issai-high, raya x_low, iseke x_low,
 *                           ru irina/denis/dmitri/ruslan medium)
 *   davron112/mms-tts-uzb-cyrl-onnx   (uz MMS, ONNX export)
 *   davron112/mms-tts-kaz-onnx        (kk MMS, ONNX export)
 *
 * Usage:
 *   bun scripts/build-voice-manifest.ts [--r2-base https://pub-xxxx.r2.dev]
 *
 * sha256 rules:
 *   - LFS files (the .onnx models): HF API provides lfs.oid == sha256
 *   - small non-LFS files (piper .onnx.json configs): downloaded + hashed
 *   - MMS tokens.txt: the CONVERTED artifact is hashed (deterministic:
 *     lines "char id", sorted by id ascending)
 */

import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

// ---------------------------------------------------------------------------
// Voice table: id -> spec
// ---------------------------------------------------------------------------

interface FileSpec {
  /** final local path, relative to voices/ dir */
  dest: string;
  /** HF repo */
  repo: string;
  /** path inside the repo of the FINAL artifact (or its source when transformed) */
  repoPath: string;
  /** optional transform applied to the downloaded bytes */
  transform?: "vocab-to-tokens";
}

interface VoiceSpec {
  id: string;
  engine: "piper" | "mms";
  lang: "kk" | "ru" | "uz";
  name: string;
  gender: "female" | "male";
  tier: string;
  license: string;
  recommended?: boolean;
  preview?: { repo: string; path: string };
  files: FileSpec[];
}

const PIPER = "rhasspy/piper-voices";

const VOICES: VoiceSpec[] = [
  {
    id: "kk-issai",
    engine: "piper",
    lang: "kk",
    name: "Issai — Kazakh (high)",
    gender: "female",
    tier: "high",
    license: "ISSAI Kazakh TTS dataset (NU ISSAI), piper-voices",
    recommended: true,
    preview: { repo: PIPER, path: "kk/kk_KZ/issai/high/samples/speaker_0.mp3" },
    files: [
      { dest: "kk/kk_KZ-issai-high.onnx", repo: PIPER, repoPath: "kk/kk_KZ/issai/high/kk_KZ-issai-high.onnx" },
      { dest: "kk/kk_KZ-issai-high.onnx.json", repo: PIPER, repoPath: "kk/kk_KZ/issai/high/kk_KZ-issai-high.onnx.json" },
    ],
  },
  {
    id: "kk-raya",
    engine: "piper",
    lang: "kk",
    name: "Raya — Kazakh (x_low)",
    gender: "female",
    tier: "x_low",
    license: "rhasspy/piper-voices kk_KZ raya (x_low)",
    recommended: true,
    preview: { repo: PIPER, path: "kk/kk_KZ/raya/x_low/samples/speaker_0.mp3" },
    files: [
      { dest: "kk/kk_KZ-raya-x_low.onnx", repo: PIPER, repoPath: "kk/kk_KZ/raya/x_low/kk_KZ-raya-x_low.onnx" },
      { dest: "kk/kk_KZ-raya-x_low.onnx.json", repo: PIPER, repoPath: "kk/kk_KZ/raya/x_low/kk_KZ-raya-x_low.onnx.json" },
    ],
  },
  {
    id: "kk-iseke",
    engine: "piper",
    lang: "kk",
    name: "Iseke — Kazakh (x_low)",
    gender: "female",
    tier: "x_low",
    license: "rhasspy/piper-voices kk_KZ iseke (x_low)",
    recommended: true,
    preview: { repo: PIPER, path: "kk/kk_KZ/iseke/x_low/samples/speaker_0.mp3" },
    files: [
      { dest: "kk/kk_KZ-iseke-x_low.onnx", repo: PIPER, repoPath: "kk/kk_KZ/iseke/x_low/kk_KZ-iseke-x_low.onnx" },
      { dest: "kk/kk_KZ-iseke-x_low.onnx.json", repo: PIPER, repoPath: "kk/kk_KZ/iseke/x_low/kk_KZ-iseke-x_low.onnx.json" },
    ],
  },
  {
    id: "kk-mms",
    engine: "mms",
    lang: "kk",
    name: "MMS Kazakh (facebook, ONNX)",
    gender: "female",
    tier: "facebook-mms",
    license: "CC-BY-NC-4.0 (Meta MMS), ONNX export davron112",
    recommended: true,
    files: [
      { dest: "kk/mms-kaz.onnx", repo: "davron112/mms-tts-kaz-onnx", repoPath: "onnx/model.onnx" },
      { dest: "kk/mms-kaz-tokens.txt", repo: "davron112/mms-tts-kaz-onnx", repoPath: "vocab.json", transform: "vocab-to-tokens" },
    ],
  },
  {
    id: "ru-irina",
    engine: "piper",
    lang: "ru",
    name: "Irina — Russian (medium)",
    gender: "female",
    tier: "medium",
    license: "ru_RU irina (piper-voices)",
    recommended: true,
    preview: { repo: PIPER, path: "ru/ru_RU/irina/medium/samples/speaker_0.mp3" },
    files: [
      { dest: "ru/ru_RU-irina-medium.onnx", repo: PIPER, repoPath: "ru/ru_RU/irina/medium/ru_RU-irina-medium.onnx" },
      { dest: "ru/ru_RU-irina-medium.onnx.json", repo: PIPER, repoPath: "ru/ru_RU/irina/medium/ru_RU-irina-medium.onnx.json" },
    ],
  },
  {
    id: "ru-denis",
    engine: "piper",
    lang: "ru",
    name: "Denis — Russian (medium)",
    gender: "male",
    tier: "medium",
    license: "ru_RU denis (piper-voices)",
    preview: { repo: PIPER, path: "ru/ru_RU/denis/medium/samples/speaker_0.mp3" },
    files: [
      { dest: "ru/ru_RU-denis-medium.onnx", repo: PIPER, repoPath: "ru/ru_RU/denis/medium/ru_RU-denis-medium.onnx" },
      { dest: "ru/ru_RU-denis-medium.onnx.json", repo: PIPER, repoPath: "ru/ru_RU/denis/medium/ru_RU-denis-medium.onnx.json" },
    ],
  },
  {
    id: "ru-dmitri",
    engine: "piper",
    lang: "ru",
    name: "Dmitri — Russian (medium)",
    gender: "male",
    tier: "medium",
    license: "ru_RU dmitri (piper-voices)",
    preview: { repo: PIPER, path: "ru/ru_RU/dmitri/medium/samples/speaker_0.mp3" },
    files: [
      { dest: "ru/ru_RU-dmitri-medium.onnx", repo: PIPER, repoPath: "ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium.onnx" },
      { dest: "ru/ru_RU-dmitri-medium.onnx.json", repo: PIPER, repoPath: "ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium.onnx.json" },
    ],
  },
  {
    id: "ru-ruslan",
    engine: "piper",
    lang: "ru",
    name: "Ruslan — Russian (medium)",
    gender: "male",
    tier: "medium",
    license: "ru_RU ruslan (piper-voices)",
    preview: { repo: PIPER, path: "ru/ru_RU/ruslan/medium/samples/speaker_0.mp3" },
    files: [
      { dest: "ru/ru_RU-ruslan-medium.onnx", repo: PIPER, repoPath: "ru/ru_RU/ruslan/medium/ru_RU-ruslan-medium.onnx" },
      { dest: "ru/ru_RU-ruslan-medium.onnx.json", repo: PIPER, repoPath: "ru/ru_RU/ruslan/medium/ru_RU-ruslan-medium.onnx.json" },
    ],
  },
  {
    id: "uz-mms",
    engine: "mms",
    lang: "uz",
    name: "MMS Uzbek Cyrillic (facebook, ONNX)",
    gender: "female",
    tier: "facebook-mms",
    license: "CC-BY-NC-4.0 (Meta MMS), ONNX export davron112",
    recommended: true,
    files: [
      { dest: "uz/mms-uzb-cyrillic.onnx", repo: "davron112/mms-tts-uzb-cyrl-onnx", repoPath: "onnx/model.onnx" },
      { dest: "uz/mms-uzb-tokens.txt", repo: "davron112/mms-tts-uzb-cyrl-onnx", repoPath: "vocab.json", transform: "vocab-to-tokens" },
    ],
  },
];

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const hfResolve = (repo: string, path: string) =>
  `https://huggingface.co/${repo}/resolve/main/${path}`;

async function hfTree(repo: string, subpath: string): Promise<{ path: string; size: number; lfs?: { oid: string; size: number } }[]> {
  const res = await fetch(`https://huggingface.co/api/models/${repo}/tree/main/${subpath}?recursive=true`);
  if (!res.ok) throw new Error(`HF tree ${repo}/${subpath}: HTTP ${res.status}`);
  return (await res.json()) as any;
}

async function fetchBytes(url: string): Promise<Buffer> {
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`fetch ${url}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** vocab.json {"char": id} -> deterministic tokens.txt ("char id" lines, id asc). */
function vocabToTokens(vocabJson: string): string {
  const map = JSON.parse(vocabJson) as Record<string, number>;
  const lines = Object.entries(map)
    .sort((a, b) => a[1] - b[1])
    .map(([ch, id]) => `${ch} ${id}`);
  return `${lines.join("\n")}\n`;
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

async function main() {
  const r2Base = process.argv.find((a) => a.startsWith("--r2-base="))?.split("=")[1];
  const ghBase = process.argv.find((a) => a.startsWith("--gh-release="))?.split("=")[1];
  console.log(`[manifest] mirrors: r2=${r2Base ?? "-"} gh=${ghBase ?? "-"}`);

  // pre-fetch recursive trees once per repo+subpath
  const treeCache = new Map<string, any[]>();
  async function findFile(repo: string, repoPath: string) {
    // repoPath like "kk/kk_KZ/issai/high/kk_KZ-issai-high.onnx" — tree root = dir part up to depth 3
    const parts = repoPath.split("/");
    const dir = parts.slice(0, Math.min(3, parts.length - 1)).join("/");
    const key = `${repo}|${dir}`;
    if (!treeCache.has(key)) {
      try {
        treeCache.set(key, await hfTree(repo, dir));
      } catch (e) {
        treeCache.set(key, []);
      }
    }
    const list = treeCache.get(key)!;
    return list.find((f) => f.path === repoPath);
  }

  const out: any[] = [];
  for (const v of VOICES) {
    const files: any[] = [];
    for (const f of v.files) {
      const meta = await findFile(f.repo, f.repoPath);
      if (!meta) throw new Error(`[manifest] ${v.id}: file not found on HF: ${f.repo}/${f.repoPath}`);
      let finalBytes: Buffer;
      let sha: string;
      if (meta.lfs) {
        // big model file: sha256 == lfs.oid, no download needed
        sha = meta.lfs.oid;
        finalBytes = Buffer.alloc(0); // not materialized here
      } else {
        const raw = await fetchBytes(hfResolve(f.repo, f.repoPath));
        finalBytes = f.transform === "vocab-to-tokens" ? Buffer.from(vocabToTokens(raw.toString("utf-8"))) : raw;
        sha = createHash("sha256").update(finalBytes).digest("hex");
      }
      const sources: { url: string; transform?: string }[] = [];
      // canonical source first, then mirrors (fallback when the primary is down)
      sources.push({ url: hfResolve(f.repo, f.repoPath), transform: f.transform });
      // github release assets are flat (basename); r2 mirrors the local layout
      if (ghBase) sources.push({ url: `${ghBase}/${f.dest.split("/").pop()}` });
      if (r2Base) sources.push({ url: `${r2Base}/${f.dest}` });
      files.push({
        path: f.dest,
        size: f.transform === "vocab-to-tokens" && finalBytes.length ? finalBytes.length : meta.size,
        sha256: sha,
        sources,
      });
    }
    const voice: any = {
      id: v.id,
      engine: v.engine,
      lang: v.lang,
      name: v.name,
      gender: v.gender,
      tier: v.tier,
      license: v.license,
      sizeBytes: files.reduce((n, x) => n + x.size, 0),
      files,
    };
    if (v.recommended) voice.recommended = true;
    if (v.preview) voice.previewUrl = hfResolve(v.preview.repo, v.preview.path);
    out.push(voice);
    console.log(`[manifest] ${v.id}: ${files.length} files, ${(voice.sizeBytes / 1e6).toFixed(1)} MB`);
  }

  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    r2Base: r2Base ?? null,
    ghBase: ghBase ?? null,
    voices: out,
  };
  writeFileSync(
    new URL("../mini-services/aytu-tts/voices.json", import.meta.url),
    JSON.stringify(manifest, null, 2) + "\n"
  );
  console.log(`[manifest] wrote mini-services/aytu-tts/voices.json (${out.length} voices)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
