/**
 * AYTU+ cloud engines (cartesia / gtranslate / deepgram) — ASR round-trip.
 *
 * Complements tts-engines.test.ts (format/routing checks, no listening) by
 * closing the loop through the z-ai ASR, same as tts-asr-roundtrip.test.ts
 * does for the local voices:
 *   1. Cartesia ru  — «Привет! Меня зовут Айдос. Я хочу пить воду.»
 *   2. GTranslate ru — «Привет, друг. Как дела?»
 *   3. DeepGram en  — "Hello world. This is a test."
 *
 * Assertions (ASR is nondeterministic multilingual, so both forms count):
 *   ru: non-empty AND (contains Cyrillic OR fuzzy-matches ≥3 source words)
 *   en: non-empty Latin-script AND ≥3 fuzzy-matched source words
 *
 * NOTE: the z-ai ASR only accepts WAV and WebM input — Cartesia already
 * returns WAV, but gtranslate/deepgram return MP3, so their audio is
 * converted to 16kHz mono WAV with ffmpeg before transcription.
 *
 * Prereqs: app on :3000, CARTESIA_API_KEY/DEEPGRAM_API_KEY set, ffmpeg, z-ai CLI.
 * Run: bun test tests/tts-engines-asr.test.ts   (budget ~8 min; 429s back off)
 */

import { describe, test, expect, beforeAll } from "bun:test";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = "http://localhost:3000";

// ---------------------------------------------------------------------------
// helpers (romanization map = Kazakh superset, covers Russian Cyrillic too)
// ---------------------------------------------------------------------------

const CYR: Record<string, string> = {
  а: "a", ә: "a", б: "b", в: "v", г: "g", ғ: "g", д: "d", е: "e", ё: "yo",
  ж: "j", з: "z", и: "i", й: "y", к: "k", қ: "k", л: "l", м: "m", н: "n",
  ң: "n", о: "o", ө: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ұ: "u",
  ү: "u", ф: "f", х: "h", һ: "h", ц: "c", ч: "ch", ш: "sh", щ: "sh",
  ъ: "", ы: "i", ь: "", э: "e", ю: "yu", я: "ya", і: "i",
};

export function romanize(s: string): string {
  return s
    .toLowerCase()
    .split("")
    .map((ch) => CYR[ch] ?? (/[a-z0-9\s]/.test(ch) ? ch : ""))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[m][n];
}

export function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  if (!max) return 1;
  return 1 - levenshtein(a, b) / max;
}

/** how many words of `expected` (≥2 chars) fuzzy-appear in `heard` (sim ≥ 0.6) */
export function matchedWords(expected: string, heard: string): number {
  const exp = romanize(expected).split(/\s+/).filter((w) => w.length >= 2);
  const got = romanize(heard).split(/\s+/).filter((w) => w.length >= 2);
  let n = 0;
  for (const w of exp) {
    if (got.some((g) => g === w || similarity(w, g) >= 0.6)) n++;
  }
  return n;
}

const hasCyrillic = (s: string) => /[а-яёәғқңөұүһі]/i.test(s);
const hasLatin = (s: string) => /[a-z]/i.test(s);

// ---------------------------------------------------------------------------
// synth via POST /api/tts (+ ffmpeg MP3→WAV, ASR accepts only WAV/WebM)
// ---------------------------------------------------------------------------

function run(cmd: string, args: string[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: "ignore" });
    p.on("close", resolve);
    p.on("error", reject);
  });
}

async function ttsToFile(body: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${APP}/api/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`/api/tts ${body.engine} failed: ${res.status}`);
  const engine = res.headers.get("X-Aytu-Engine") ?? String(body.engine);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength < 2000) throw new Error(`${engine}: suspiciously small audio (${buf.byteLength}B)`);

  const dir = mkdtempSync(join(tmpdir(), "aytu-eng-asr-"));
  const raw = join(dir, "clip.bin");
  writeFileSync(raw, buf);
  // WAV (cartesia) passes through; MP3 (gtranslate/deepgram) → 16kHz mono WAV
  const b = buf.subarray(0, 4);
  const isWav = b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46;
  if (isWav) return raw;
  const wav = join(dir, "clip.wav");
  const code = await run("ffmpeg", ["-y", "-i", raw, "-ar", "16000", "-ac", "1", wav]);
  if (code !== 0) throw new Error(`ffmpeg mp3→wav exited ${code} (engine ${engine})`);
  return wav;
}

// ---------------------------------------------------------------------------
// z-ai ASR (rate-limited: 429 → 12/24/36s backoff, 4 attempts)
// ---------------------------------------------------------------------------

async function asrFile(file: string): Promise<string> {
  const out = file.replace(/\.(wav|bin)$/, ".asr.json");
  for (let attempt = 1; attempt <= 4; attempt++) {
    const code = await run("z-ai", ["asr", "-f", file, "-o", out]);
    if (code === 0) {
      const data = JSON.parse(readFileSync(out, "utf-8"));
      return String(data.text ?? "").trim();
    }
    if (attempt < 4) {
      const waitMs = 12_000 * attempt;
      console.log(`    asr 429/rate-limited, retrying in ${waitMs / 1000}s (attempt ${attempt + 1}/4)`);
      await new Promise((r) => setTimeout(r, waitMs));
    } else {
      throw new Error(`z-ai asr exited ${code} after retries — check could not run`);
    }
  }
  throw new Error("unreachable");
}

/** best of 2 ASR passes (nondeterministic multilingual output), spaced 4s */
async function asrBest(file: string): Promise<string> {
  let best = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const heard = await asrFile(file);
    if (heard.length > best.length) best = heard;
    if (attempt === 1) await new Promise((r) => setTimeout(r, 4000));
  }
  return best;
}

// ---------------------------------------------------------------------------
// suite
// ---------------------------------------------------------------------------

beforeAll(async () => {
  const res = await fetch(`${APP}/api/health`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("app not reachable on :3000");
});

describe("ASR round-trip — new cloud engines (cartesia / gtranslate / deepgram)", () => {
  test("cartesia ru: «Привет! Меня зовут Айдос. Я хочу пить воду.» → intelligible Russian", async () => {
    const src = "Привет! Меня зовут Айдос. Я хочу пить воду.";
    const file = await ttsToFile({ text: src, lang: "ru", engine: "cartesia" });
    const heard = await asrBest(file);
    const words = matchedWords(src, heard);
    console.log(`    cartesia ru round-trip: "${src}" ⇄ "${heard}" (cyr=${hasCyrillic(heard)}, words=${words})`);
    expect(heard.length).toBeGreaterThan(1);
    expect(hasCyrillic(heard) || words >= 3).toBe(true);
  }, 300_000);

  test("gtranslate ru: «Привет, друг. Как дела?» → intelligible Russian", async () => {
    const src = "Привет, друг. Как дела?";
    const file = await ttsToFile({ text: src, lang: "ru", engine: "gtranslate" });
    const heard = await asrBest(file);
    const words = matchedWords(src, heard);
    console.log(`    gtranslate ru round-trip: "${src}" ⇄ "${heard}" (cyr=${hasCyrillic(heard)}, words=${words})`);
    expect(heard.length).toBeGreaterThan(1);
    expect(hasCyrillic(heard) || words >= 3).toBe(true);
  }, 300_000);

  test("deepgram en: \"Hello world. This is a test.\" → Latin transcription, ≥3 matching words", async () => {
    const src = "Hello world. This is a test.";
    const file = await ttsToFile({ text: src, lang: "en", engine: "deepgram" });
    const heard = await asrBest(file);
    const words = matchedWords(src, heard);
    console.log(`    deepgram en round-trip: "${src}" ⇄ "${heard}" (latin=${hasLatin(heard)}, words=${words})`);
    expect(heard.length).toBeGreaterThan(1);
    expect(hasLatin(heard)).toBe(true);
    expect(words).toBeGreaterThanOrEqual(3);
  }, 300_000);
});
