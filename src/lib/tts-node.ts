/**
 * Node-native TTS engine — NO Python required.
 *
 * Runs MMS char-token voices (kk-mms, uz-mms) directly inside the Next.js
 * server process via onnxruntime-web (WASM). This is the fallback that keeps
 * local voice models working on deployments where Python is unavailable or
 * gets wiped (Vercel serverless, the Z.ai sandbox after a re-provision,
 * self-hosted servers without a Python runtime).
 *
 * Piper voices (kk-issai, ru-*) need espeak-ng phonemization → they stay on
 * the Python path (mini-service / selfhost / Render). This engine serves the
 * MMS voices which tokenize by character (no phonemizer needed).
 *
 * Features:
 *  - model auto-download with sha256 verification (GitHub Release mirror →
 *    HuggingFace, per the committed voices.json manifest)
 *  - session LRU (2 models), disk WAV cache with sidecar metadata
 *  - dual ONNX schema support (HF transformers input_ids / raw x+x_length)
 *  - Uzbek Latin→Cyrillic transliteration (Cyrillic-only model)
 *  - speed: baked server-side on the raw schema, client-side (playbackRate)
 *    on the transformers schema — reported via speedMode exactly like the
 *    Python worker.
 */

import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

// ---------------------------------------------------------------------------
// Manifest (same file the mini-service uses; committed to git)
// ---------------------------------------------------------------------------

export interface NodeManifestFile {
  path: string;
  size: number;
  sha256: string | null;
  sources: { url: string; transform?: "vocab-to-tokens" }[];
}
export interface NodeManifestVoice {
  id: string;
  engine: "piper" | "mms";
  lang: string;
  name: string;
  gender: string;
  tier?: string;
  license?: string;
  sizeBytes?: number;
  recommended?: boolean;
  files: NodeManifestFile[];
}
interface NodeManifest {
  version: number;
  ghBase?: string | null;
  r2Base?: string | null;
  voices: NodeManifestVoice[];
}

function projectRoot(): string {
  return process.cwd();
}

function manifestCandidates(): string[] {
  const list = [process.env.AYTU_NODE_MANIFEST, join(projectRoot(), "mini-services/aytu-tts/voices.json"), join("/tmp/aytu-node", "voices.json")].filter(Boolean) as string[];
  return list;
}

let manifestCache: NodeManifest | null = null;
export function loadNodeManifest(): NodeManifest {
  if (manifestCache) return manifestCache;
  for (const p of manifestCandidates()) {
    try {
      const m = JSON.parse(readFileSync(p, "utf-8")) as NodeManifest;
      if (m && Array.isArray(m.voices)) {
        manifestCache = m;
        return m;
      }
    } catch {
      /* try next */
    }
  }
  return { version: 0, voices: [] };
}

// ---------------------------------------------------------------------------
// Directories — prefer the project voices dir (dev / selfhost / fly), fall
// back to a writable temp cache (Vercel serverless: /tmp)
// ---------------------------------------------------------------------------

function dirWritable(p: string): boolean {
  try {
    mkdirSync(p, { recursive: true });
    const probe = join(p, ".write-probe");
    writeFileSync(probe, "1");
    unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

let voicesDirCache: string | null = null;
export function nodeVoicesDir(): string {
  if (voicesDirCache) return voicesDirCache;
  const candidates = [
    process.env.AYTU_NODE_VOICES,
    join(projectRoot(), "mini-services/aytu-tts/voices"),
    "/tmp/aytu-node/voices",
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    if (dirWritable(c)) {
      voicesDirCache = c;
      return c;
    }
  }
  voicesDirCache = "/tmp/aytu-node/voices";
  mkdirSync(voicesDirCache, { recursive: true });
  return voicesDirCache;
}

let cacheDirCache: string | null = null;
export function nodeWavCacheDir(): string {
  if (cacheDirCache) return cacheDirCache;
  const inProject = join(projectRoot(), "mini-services/aytu-tts/cache/node");
  cacheDirCache = dirWritable(inProject) ? inProject : "/tmp/aytu-node/wav";
  mkdirSync(cacheDirCache, { recursive: true });
  return cacheDirCache;
}

// ---------------------------------------------------------------------------
// Model files: resolve locally or download (sha256-verified, atomic rename)
// ---------------------------------------------------------------------------

const ensureInflight = new Map<string, Promise<string | null>>();

function sha256File(p: string): string | null {
  try {
    return createHash("sha256").update(readFileSync(p)).digest("hex");
  } catch {
    return null;
  }
}

async function downloadFile(file: NodeManifestFile): Promise<string | null> {
  const dest = join(nodeVoicesDir(), file.path);
  mkdirSync(dirname(dest), { recursive: true });
  const tmp = `${dest}.part`;
  for (const src of file.sources) {
    try {
      const res = await fetch(src.url, { redirect: "follow", signal: AbortSignal.timeout(180_000) });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const hash = createHash("sha256");
      const chunks: Buffer[] = [];
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          hash.update(value);
          chunks.push(Buffer.from(value));
        }
      }
      let bytes = Buffer.concat(chunks);
      if (src.transform === "vocab-to-tokens") {
        const map = JSON.parse(bytes.toString("utf-8")) as Record<string, number>;
        const lines = Object.entries(map)
          .sort((a, b) => a[1] - b[1])
          .map(([ch, id]) => `${ch} ${id}`);
        bytes = Buffer.from(`${lines.join("\n")}\n`, "utf-8");
      }
      const sha = hash.digest("hex");
      if (file.sha256 && sha !== file.sha256) throw new Error(`sha256 mismatch (${sha.slice(0, 10)})`);
      writeFileSync(tmp, bytes);
      renameSync(tmp, dest);
      return dest;
    } catch {
      unlinkSync(tmp);
      /* try next source */
    }
  }
  return null;
}

/** Make sure all files of a manifest voice exist (and hash-verify lazily). Returns null on failure. */
export async function ensureNodeVoice(voiceId: string): Promise<string | null> {
  const existing = ensureInflight.get(voiceId);
  if (existing) return existing;
  const p = (async () => {
    const v = loadNodeManifest().voices.find((x) => x.id === voiceId && x.engine === "mms");
    if (!v) return null;
    for (const f of v.files) {
      const dest = join(nodeVoicesDir(), f.path);
      if (existsSync(dest) && statSync(dest).size === f.size) continue; // fast path
      const got = await downloadFile(f);
      if (!got) return null;
    }
    return voiceId;
  })();
  ensureInflight.set(voiceId, p);
  try {
    return await p;
  } finally {
    ensureInflight.delete(voiceId);
  }
}

// ---------------------------------------------------------------------------
// onnxruntime — native (onnxruntime-node) preferred: ~295MB RSS, 0.4s/synth.
// WASM (onnxruntime-web) fallback: bigger memory (~1GB), zero native binary.
// AYTU_NODE_ENGINE=0 disables both (e.g. memory-constrained serverless).
// ---------------------------------------------------------------------------

type OrtSession = {
  inputNames: Iterable<string>;
  outputNames: Iterable<string>;
  run(feeds: Record<string, unknown>): Promise<Record<string, { data: Float32Array | Float64Array }>>;
  release?(): Promise<void>;
};
type OrtModule = {
  env?: { wasm: { numThreads: number; simd: boolean; proxy?: boolean } };
  Tensor: new (type: "int64" | "float32", data: BigInt64Array | Float32Array, dims: number[]) => unknown;
  InferenceSession: { create(path: string, opts?: Record<string, unknown>): Promise<OrtSession> };
};

interface OrtChoice {
  mod: OrtModule;
  kind: "native" | "wasm";
}
let ortChoice: OrtChoice | null | undefined; // undefined = not tried yet

async function loadOrt(): Promise<OrtChoice | null> {
  if (process.env.AYTU_NODE_ENGINE === "0") return null;
  // 1) native — memory-efficient (277MB) and fast (0.4s/synth)
  try {
    const mod: unknown = await import("onnxruntime-node");
    const m = (mod as { default?: unknown }).default ?? mod;
    console.log("[tts-node] onnxruntime: native");
    return { mod: m as OrtModule, kind: "native" };
  } catch (e) {
    console.warn("[tts-node] onnxruntime-node unavailable (falling back to wasm):", String(e).slice(0, 200));
  }
  // 2) wasm — no native binary, but ~1GB RSS (only for constrained bundles)
  try {
    const mod: unknown = await import("onnxruntime-web");
    const m = ((mod as { default?: unknown }).default ?? mod) as OrtModule & { env?: { wasm: { numThreads: number; simd: boolean } } };
    if (m.env) {
      m.env.wasm.numThreads = 1;
      m.env.wasm.simd = true;
    }
    return { mod: m as OrtModule, kind: "wasm" };
  } catch {
    return null;
  }
}

async function getOrt(): Promise<OrtModule | null> {
  if (ortChoice === undefined) ortChoice = await loadOrt();
  return ortChoice?.mod ?? null;
}

async function getOrtKind(): Promise<"native" | "wasm" | null> {
  if (ortChoice === undefined) ortChoice = await loadOrt();
  return ortChoice?.kind ?? null;
}

/** Is the Node engine usable at all (any ort runtime present)? */
export async function nodeEngineAvailable(): Promise<boolean> {
  return (await getOrt()) !== null;
}

// session LRU — native: 2 (2×295MB), wasm: 1 (memory safety)
const sessionLru = new Map<string, Promise<OrtSession>>();
const tokenMaps = new Map<string, Map<string, number>>();
const sessionLastUsed = new Map<string, number>();

// wasm sessions never return memory to the OS after release — cap the idle
// time so a one-off use does not pin ~1GB forever (sandbox/dev safety)
const WASM_IDLE_RELEASE_MS = 180_000;
let idleTimer: ReturnType<typeof setInterval> | null = null;
function scheduleIdleReleaser() {
  if (idleTimer) return;
  idleTimer = setInterval(async () => {
    const now = Date.now();
    for (const [voiceId, last] of sessionLastUsed) {
      if (now - last < WASM_IDLE_RELEASE_MS) continue;
      const p = sessionLru.get(voiceId);
      sessionLru.delete(voiceId);
      tokenMaps.delete(voiceId);
      sessionLastUsed.delete(voiceId);
      try {
        const s = await p;
        await s?.release?.();
      } catch {
        /* best effort */
      }
    }
  }, 60_000);
  idleTimer.unref?.();
}

async function getSession(voiceId: string): Promise<OrtSession | null> {
  if (sessionLru.has(voiceId)) {
    const s = sessionLru.get(voiceId)!;
    sessionLru.delete(voiceId);
    sessionLru.set(voiceId, s); // refresh
    sessionLastUsed.set(voiceId, Date.now());
    return s;
  }
  const v = loadNodeManifest().voices.find((x) => x.id === voiceId && x.engine === "mms");
  if (!v) return null;
  const modelPath = join(nodeVoicesDir(), v.files[0].path); // first file = .onnx
  const tokensPath = join(nodeVoicesDir(), v.files[1]?.path ?? v.files[0].path.replace(/\.onnx$/, "-tokens.txt"));
  if (!existsSync(modelPath) || !existsSync(tokensPath)) return null;
  const tokens = new Map<string, number>();
  for (const line of readFileSync(tokensPath, "utf-8").split("\n")) {
    const parts = line.split(" ");
    if (parts.length === 2) tokens.set(parts[0], parseInt(parts[1], 10));
  }
  const ort = await getOrt();
  if (!ort) return null;
  const kind = (await getOrtKind())!;
  const p = ort.InferenceSession.create(
    modelPath,
    kind === "native"
      ? { executionProviders: ["cpu"] }
      : { executionProviders: ["wasm"], graphOptimizationLevel: "all" }
  );
  sessionLru.set(voiceId, p);
  tokenMaps.set(voiceId, tokens);
  sessionLastUsed.set(voiceId, Date.now());
  if (kind === "wasm") scheduleIdleReleaser();
  const lruMax = kind === "native" ? 2 : 1;
  while (sessionLru.size > lruMax) {
    const oldest = sessionLru.keys().next().value as string;
    sessionLru.delete(oldest);
    tokenMaps.delete(oldest);
    sessionLastUsed.delete(oldest);
  }
  try {
    return await p;
  } catch (e) {
    sessionLru.delete(voiceId);
    tokenMaps.delete(voiceId);
    sessionLastUsed.delete(voiceId);
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Uzbek Latin -> Cyrillic (mirror of the Python worker table)
// ---------------------------------------------------------------------------

const LATIN_TO_CYRILLIC: [string, string][] = [
  ["yo", "ё"], ["yu", "ю"], ["ya", "я"], ["ts", "ц"], ["ch", "ч"], ["sh", "ш"],
  ["g`", "ғ"], ["o`", "ў"], ["a", "а"], ["b", "б"], ["d", "д"], ["e", "е"],
  ["f", "ф"], ["g", "г"], ["h", "ҳ"], ["i", "и"], ["j", "ж"], ["k", "к"],
  ["l", "л"], ["m", "м"], ["n", "н"], ["o", "о"], ["p", "п"], ["q", "қ"],
  ["r", "р"], ["s", "с"], ["t", "т"], ["u", "у"], ["v", "в"], ["x", "х"],
  ["y", "й"], ["z", "з"], ["'", "ъ"], ["’", "ъ"],
];

export function uzLatinToCyrillic(text: string): string {
  let t = text.toLowerCase();
  for (const [lat, cyr] of LATIN_TO_CYRILLIC) t = t.split(lat).join(cyr);
  return t;
}

// ---------------------------------------------------------------------------
// Synthesis (dual schema — port of worker.py synth_mms)
// ---------------------------------------------------------------------------

export interface NodeSynthResult {
  wav: Buffer;
  key: string;
  duration: number;
  sampleRate: number;
  speedMode: "server" | "client";
}

export function nodeCacheKey(text: string, voice: string, speed: number): string {
  return createHash("sha256").update(`${text}|${voice}|${Math.round(speed * 100) / 100}`).digest("hex");
}

function wavFromPcm16(pcm: Buffer, sampleRate: number): Buffer {
  const hdr = Buffer.alloc(44);
  hdr.write("RIFF", 0);
  hdr.writeUInt32LE(36 + pcm.length, 4);
  hdr.write("WAVE", 8);
  hdr.write("fmt ", 12);
  hdr.writeUInt32LE(16, 16);
  hdr.writeUInt16LE(1, 20);
  hdr.writeUInt16LE(1, 22);
  hdr.writeUInt32LE(sampleRate, 24);
  hdr.writeUInt32LE(sampleRate * 2, 28);
  hdr.writeUInt16LE(2, 32);
  hdr.writeUInt16LE(16, 34);
  hdr.write("data", 36);
  hdr.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([hdr, pcm]);
}

/** List MMS voices the Node engine can serve, with live on-disk status. */
export function listNodeVoices(): Array<NodeManifestVoice & { available: boolean }> {
  const dir = nodeVoicesDir();
  return loadNodeManifest()
    .voices.filter((v) => v.engine === "mms")
    .map((v) => ({
      ...v,
      available: v.files.every((f) => existsSync(join(dir, f.path)) && statSync(join(dir, f.path)).size === f.size),
    }));
}

export async function synthesizeWithNode(text: string, voiceId: string, speedRaw: number): Promise<NodeSynthResult> {
  const speed = Math.min(1.5, Math.max(0.5, Number(speedRaw) || 1.0));
  const key = nodeCacheKey(text, voiceId, speed);

  // disk cache (sidecar carries speedMode/sampleRate/duration like the worker)
  const cachePath = join(nodeWavCacheDir(), `${key}.wav`);
  const sidecarPath = `${cachePath}.json`;
  if (existsSync(cachePath) && existsSync(sidecarPath)) {
    try {
      const meta = JSON.parse(readFileSync(sidecarPath, "utf-8")) as NodeSynthResult;
      return { ...meta, wav: readFileSync(cachePath) };
    } catch {
      /* fall through to synth */
    }
  }

  const manifest = loadNodeManifest();
  const voice = manifest.voices.find((x) => x.id === voiceId && x.engine === "mms");
  if (!voice) throw new Error(`node engine: unknown mms voice "${voiceId}"`);

  const ensured = await ensureNodeVoice(voiceId);
  if (!ensured) throw new Error(`node engine: model "${voiceId}" unavailable (download failed)`);

  const session = await getSession(voiceId);
  if (!session) throw new Error("node engine: onnxruntime unavailable");
  const tokens = tokenMaps.get(voiceId)!;

  let normalized = text.replace(/\s+/g, " ").trim();
  if (voice.lang === "uz") normalized = uzLatinToCyrillic(normalized);

  const inputNames = new Set(Array.from(session.inputNames).map(String));
  let speedMode: "server" | "client" = "client";
  let samples: Float32Array;

  if (inputNames.has("x")) {
    // ---- raw MMS graph: blank interleave outside the graph, server-side speed
    speedMode = "server";
    const ids: number[] = [];
    const chars = normalized.split("");
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      if (c === " ") ids.push(tokens.get(" ") ?? 44);
      else if (tokens.has(c)) ids.push(tokens.get(c)!);
      else continue;
      if (i < chars.length - 1) ids.push(0);
    }
    if (!ids.length) throw new Error("empty token sequence");
    const ort = (await getOrt())!;
    const out = await session.run({
      x: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      x_length: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
      noise_scale: new ort.Tensor("float32", new Float32Array([0.667]), [1]),
      length_scale: new ort.Tensor("float32", new Float32Array([1 / speed]), [1]),
      noise_scale_w: new ort.Tensor("float32", new Float32Array([0.8]), [1]),
    });
    const first = out[Array.from(session.outputNames)[0] as string];
    const wave = Array.isArray(first.data) ? (first.data as unknown as number[][])[0] : (first.data as Float32Array);
    samples = Float32Array.from(wave as ArrayLike<number>);
  } else {
    // ---- HF transformers export: interleave inside the graph, client-side speed
    const ids: number[] = [];
    for (const c of normalized) if (tokens.has(c)) ids.push(tokens.get(c)!);
    if (!ids.length) throw new Error("empty token sequence");
    const ort = (await getOrt())!;
    const out = await session.run({
      input_ids: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      attention_mask: new ort.Tensor("int64", BigInt64Array.from(ids.map(() => BigInt(1))), [1, ids.length]),
    });
    const first = out[Array.from(session.outputNames)[0] as string];
    const wave = Array.isArray(first.data) ? (first.data as unknown as number[][])[0] : (first.data as Float32Array);
    samples = Float32Array.from(wave as ArrayLike<number>);
  }

  // float32 [-1,1] -> int16 PCM + 150ms tail (parity with the Python worker)
  const tail = Math.round(0.15 * 16000);
  const pcm = Buffer.alloc((samples.length + tail) * 2);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    pcm.writeInt16LE(Math.round(s * 32767), i * 2);
  }
  const wav = wavFromPcm16(pcm, 16000);
  const result: NodeSynthResult = {
    wav,
    key,
    duration: pcm.length / 2 / 16000,
    sampleRate: 16000,
    speedMode,
  };
  try {
    writeFileSync(cachePath, wav);
    writeFileSync(
      sidecarPath,
      JSON.stringify({ key, duration: result.duration, sampleRate: 16000, speedMode })
    );
  } catch {
    /* cache is best-effort */
  }
  return result;
}
