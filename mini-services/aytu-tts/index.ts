/**
 * AYTU+ TTS Service (voice-manager edition)
 * Bun HTTP server on port 3031 wrapping a persistent Python TTS worker
 * (Piper: Kazakh + Russian; MMS ONNX: Kazakh + Uzbek) with disk caching.
 *
 * Self-healing design (survives environment resets that wipe voices/ and
 * the python venv — both are gitignored / outside the repo):
 *   - python deps auto-repair: resolve a python that can `import piper`;
 *     otherwise create/repair a venv and pip install in the background.
 *     /api/health reports deps: ready|installing|error.
 *   - voice models: voices.json manifest (committed to git) lists every
 *     voice with sha256 + ordered download sources (R2 mirror, HuggingFace).
 *     Missing voices are auto-downloaded in the background with live
 *     progress (GET /api/downloads), sha256-verified, then used immediately.
 *   - custom voices: POST /api/models/install {url, name, lang, engine}
 *     installs any user-provided .onnx voice and registers it dynamically
 *     with the worker (no restart).
 *
 * Routes:
 *   GET  /api/health          -> { ok, deps, worker, piper, onnxruntime, cacheCount, downloads }
 *   GET  /api/voices          -> { ok, voices: { key: {...meta, available} } }
 *   POST /api/synthesize      -> audio/wav  { text, voice, speed }
 *                                 (missing voice -> 202 {downloading:true, downloadId})
 *   GET  /api/audio/:key      -> cached wav by key
 *   GET  /api/models          -> manifest + live install state per voice
 *   POST /api/models/install  -> {id} | {ids:[...]} | {url, name, lang, engine}
 *   GET  /api/downloads       -> { active, queue, history }
 *   POST /api/downloads/cancel   {id}
 *   POST /api/downloads/retry    {id}
 *   GET/POST /api/downloads/settings -> { settings }  (throttle config:
 *        concurrency default 1 lane, ~2 MB/s rate cap, auto-download toggle;
 *        env-overridable via AYTU_DL_*, persisted to .dl-settings.json)
 */

import { spawn, type Subprocess } from "bun";
import { resolvePythonDeps } from "./python-resolver";
import { dlSettings, updateSettings, resetSettings, pace } from "./dl-settings";
import {
  mkdirSync,
  existsSync,
  readdirSync,
  statSync,
  writeFileSync,
  readFileSync,
  renameSync,
  unlinkSync,
  rmSync,
  createWriteStream,
  copyFileSync,
  linkSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, dirname as pdirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { WriteStream } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = 3031;
const CACHE_DIR = join(__dirname, "cache");
const VOICES_DIR = join(__dirname, "voices");
const TMP_DIR = join(VOICES_DIR, ".tmp");
const INSTALLED_DIR = join(VOICES_DIR, ".installed");
const CUSTOM_JSON = join(VOICES_DIR, "custom.json");
const MANIFEST_PATH = join(__dirname, "voices.json");

// ---------------------------------------------------------------------------
// Root-level voice-model mirror (/home/z/my-project/voices) — ADDITIONAL
// fallback route (never replaces the network sources):
//   mirror-in:  a missing voice is restored from the project-root copy
//               (sha256-verified, hardlinked when possible) BEFORE any network
//               download is attempted.
//   mirror-out: after a successful network download the root copy is
//               refreshed, so the next wipe restores locally with zero traffic.
// ---------------------------------------------------------------------------
const MIRROR_VOICES_DIR = join(__dirname, "..", "..", "voices");
const mirrorFile = (rel: string) => join(MIRROR_VOICES_DIR, rel);

function sha256File(p: string): string {
  try {
    const h = createHash("sha256");
    h.update(readFileSync(p));
    return h.digest("hex");
  } catch {
    return "";
  }
}

/** Place a file from the root mirror into the service voices dir (link when
 *  possible — one physical copy on disk). Returns true when the mirror hit
 *  was installed, false when the mirror is missing/invalid for this file. */
function mirrorIn(rel: string, expectSha: string): boolean {
  const mp = mirrorFile(rel);
  if (!existsSync(mp)) return false;
  try {
    if (expectSha && sha256File(mp) !== expectSha) return false;
    const dest = join(VOICES_DIR, rel);
    mkdirSync(dirname(dest), { recursive: true });
    try {
      linkSync(mp, dest); // same-fs hardlink: zero extra disk
    } catch {
      copyFileSync(mp, dest);
    }
    return existsSync(dest);
  } catch {
    return false;
  }
}

/** Refresh the root mirror after a verified network download (best-effort). */
function mirrorOut(rel: string): void {
  try {
    const src = join(VOICES_DIR, rel);
    const mp = mirrorFile(rel);
    if (!existsSync(src) || existsSync(mp)) return;
    mkdirSync(dirname(mp), { recursive: true });
    try {
      linkSync(src, mp);
    } catch {
      copyFileSync(src, mp);
    }
  } catch {}
}

function mirrorCount(): number {
  let n = 0;
  for (const v of MANIFEST.voices) for (const f of v.files) if (existsSync(mirrorFile(f.path))) n++;
  return n;
}

mkdirSync(CACHE_DIR, { recursive: true });
mkdirSync(TMP_DIR, { recursive: true });
mkdirSync(INSTALLED_DIR, { recursive: true });
mkdirSync(MIRROR_VOICES_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface ManifestSource {
  url: string;
  transform?: "vocab-to-tokens";
}
export interface ManifestFile {
  path: string; // final path relative to voices/
  size: number;
  sha256: string; // sha256 of the FINAL artifact (null -> unknown, skip verify)
  sources: ManifestSource[];
}
export interface ManifestVoice {
  id: string;
  engine: "piper" | "mms";
  lang: string;
  name: string;
  gender: string;
  tier?: string;
  license?: string;
  sizeBytes?: number;
  recommended?: boolean;
  previewUrl?: string;
  files: ManifestFile[];
}
interface Manifest {
  version: number;
  generatedAt: string;
  r2Base: string | null;
  ghBase?: string | null;
  voices: ManifestVoice[];
}

function loadManifest(): Manifest {
  try {
    return JSON.parse(readFileSync(MANIFEST_PATH, "utf-8")) as Manifest;
  } catch {
    return { version: 0, generatedAt: "", r2Base: null, voices: [] };
  }
}
const MANIFEST = loadManifest();
const manifestById = new Map<string, ManifestVoice>(MANIFEST.voices.map((v) => [v.id, v]));

// ---------------------------------------------------------------------------
// Custom voices (installed from user-provided URLs; persisted in voices/custom.json)
// ---------------------------------------------------------------------------

interface CustomVoice {
  id: string;
  engine: "piper" | "mms";
  lang: string;
  name: string;
  gender: string;
  license: string;
  path: string; // absolute
  tokens?: string; // absolute (mms)
  installedAt: string;
}
const customVoices = new Map<string, CustomVoice>();
function loadCustom(): void {
  try {
    const raw = JSON.parse(readFileSync(CUSTOM_JSON, "utf-8")) as Record<string, CustomVoice>;
    for (const [id, v] of Object.entries(raw)) if (existsSync(v.path)) customVoices.set(id, v);
  } catch {
    /* no custom.json yet */
  }
}
function persistCustom(): void {
  const o: Record<string, CustomVoice> = {};
  for (const [k, v] of customVoices) o[k] = v;
  try {
    writeFileSync(CUSTOM_JSON, JSON.stringify(o, null, 2));
  } catch {
    /* best effort */
  }
}
loadCustom();

// ---------------------------------------------------------------------------
// Python bootstrap (self-healing after environment resets)
// ---------------------------------------------------------------------------

let depsState: "checking" | "searching" | "ready" | "installing" | "downloading" | "error" = "checking";
let depsError = "";
let pythonBin = "";

/**
 * Self-healing python bootstrap via python-resolver.ts:
 *  candidate venvs (2+: .venv + .venv-fallback clone) → PATH search →
 *  filesystem search → venv repair + pip install → portable-python
 *  auto-download when the machine has no interpreter at all.
 */
async function ensureDeps(): Promise<void> {
  const resolution = await resolvePythonDeps((state, detail) => {
    depsState = state === "searching" ? "checking" : state;
    if (state === "downloading") {
      console.log("[aytu-tts] no python found anywhere — downloading portable CPython");
    } else if (state === "installing") {
      console.log(`[aytu-tts] installing piper deps via ${detail}`);
    } else if (state === "error") {
      depsError = detail || "resolver failed";
    }
  });
  if (resolution) {
    pythonBin = resolution.bin;
    depsState = "ready";
    depsError = "";
    console.log(`[aytu-tts] python ready (${resolution.source}): ${resolution.bin}`);
    startWorker();
  } else {
    depsState = "error";
    depsError = depsError || "no usable python runtime (candidates/PATH/fs/download all failed)";
    console.error(`[aytu-tts] python deps FAILED: ${depsError}`);
  }
}

// ---------------------------------------------------------------------------
// Python worker management
// ---------------------------------------------------------------------------

let worker: Subprocess<"pipe", "pipe", "inherit"> | null = null;
const pending = new Map<string, (resp: any) => void>();
let reqSeq = 0;

function startWorker(): void {
  const bin = pythonBin || process.env.AYTU_PYTHON || "python3";
  worker = spawn({
    cmd: [bin, join(__dirname, "worker.py")],
    cwd: __dirname,
    stdin: "pipe",
    stdout: "pipe",
    stderr: "inherit",
    env: { ...process.env, AYTU_VOICES: VOICES_DIR, AYTU_TTS_CACHE: CACHE_DIR },
  });

  const readLoop = async () => {
    const reader = (worker!.stdout as unknown as ReadableStream<Uint8Array>).getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line) continue;
        try {
          const resp = JSON.parse(line);
          if (resp.id && pending.has(resp.id)) {
            pending.get(resp.id)!(resp);
            pending.delete(resp.id);
          } else if (resp.worker === "ready") {
            console.log("[aytu-tts] python worker ready");
          }
        } catch {
          // ignore non-JSON worker output
        }
      }
    }
    for (const [id, resolve] of pending) {
      resolve({ ok: false, error: "worker exited" });
      pending.delete(id);
    }
    console.error("[aytu-tts] python worker stdout closed, will restart on next request");
    worker = null;
  };
  readLoop();
}

function ensureWorker(): void {
  if (!worker) startWorker();
}

function askWorker(req: Record<string, unknown>, timeoutMs = 60_000): Promise<any> {
  if (depsState === "installing") {
    return Promise.resolve({ ok: false, error: "python deps installing", deps: "installing" });
  }
  ensureWorker();
  return new Promise((resolve) => {
    const id = `r${++reqSeq}`;
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ ok: false, error: "worker timeout" });
    }, timeoutMs);
    pending.set(id, (resp: any) => {
      clearTimeout(timer);
      resolve(resp);
    });
    const payload = JSON.stringify({ ...req, id }) + "\n";
    try {
      worker!.stdin.write(payload);
      worker!.stdin.flush();
    } catch (e) {
      pending.delete(id);
      clearTimeout(timer);
      resolve({ ok: false, error: `worker write failed: ${e}` });
    }
  });
}

// ---------------------------------------------------------------------------
// Download manager (queue, live progress, sha256 verify, cancel/retry)
// ---------------------------------------------------------------------------

type DlStatus = "queued" | "downloading" | "verifying" | "done" | "error" | "canceled";
interface DlFileState {
  path: string; // final path (relative)
  size: number;
  received: number;
  status: "pending" | "active" | "done" | "error";
  attempts: number;
  lastSource?: string;
  error?: string;
}
interface DownloadRecord {
  id: string;
  voiceId?: string; // manifest voice id
  label: string;
  auto: boolean; // started automatically by a synthesize miss
  kind: "manifest" | "custom";
  status: DlStatus;
  files: DlFileState[];
  spec: ManifestFile[]; // sources per file (custom: built at enqueue)
  bytesTotal: number;
  bytesDone: number;
  queuedAt: number;
  startedAt?: number;
  finishedAt?: number;
  speedBps: number;
  etaSec: number;
  error?: string;
  cancelRequested: boolean;
  // for custom installs
  custom?: { engine: "piper" | "mms"; lang: string; name: string; gender: string };
}

const dlQueue: DownloadRecord[] = [];
/** concurrent download slots — dlSettings.maxConcurrent (default 1: strictly
 *  sequential, "no multithreading unless configured"). slot[0] is reported as
 *  `active` for /api/health + /api/downloads back-compat. */
const dlSlots: DownloadRecord[] = [];
const dlHistory: DownloadRecord[] = [];
const MAX_ROUNDS = 3;
let dlSeq = 0;

function bytesDoneOf(r: DownloadRecord): number {
  return r.files.reduce((n, f) => n + (f.status === "done" ? f.size : f.received), 0);
}
function recompute(r: DownloadRecord): void {
  r.bytesDone = bytesDoneOf(r);
  const remain = Math.max(0, r.bytesTotal - r.bytesDone);
  r.etaSec = r.speedBps > 1024 ? Math.round(remain / r.speedBps) : -1;
}

function publicDl(r: DownloadRecord) {
  return {
    id: r.id,
    voiceId: r.voiceId,
    label: r.label,
    auto: r.auto,
    kind: r.kind,
    status: r.status,
    files: r.files.map((f) => ({ path: f.path, size: f.size, received: f.received, status: f.status, error: f.error })),
    bytesTotal: r.bytesTotal,
    bytesDone: r.bytesDone,
    percent: r.bytesTotal ? Math.round((r.bytesDone / r.bytesTotal) * 100) : 0,
    speedBps: Math.round(r.speedBps),
    etaSec: r.etaSec,
    queuedAt: r.queuedAt,
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
    error: r.error,
  };
}

/** Create a record for a manifest voice. */
function enqueueManifestVoice(v: ManifestVoice, auto: boolean): DownloadRecord {
  const rec: DownloadRecord = {
    id: `dl${++dlSeq}`,
    voiceId: v.id,
    label: v.name,
    auto,
    kind: "manifest",
    status: "queued",
    files: v.files.map((f) => ({ path: f.path, size: f.size, received: 0, status: "pending", attempts: 0 })),
    spec: v.files,
    bytesTotal: v.files.reduce((n, f) => n + f.size, 0),
    bytesDone: 0,
    queuedAt: Date.now(),
    speedBps: 0,
    etaSec: -1,
    cancelRequested: false,
  };
  dlQueue.push(rec);
  console.log(`[aytu-tts] queued install: ${v.id} (${(rec.bytesTotal / 1e6).toFixed(1)} MB, auto=${auto})`);
  pump();
  return rec;
}

/** Create a record for a custom URL install. */
function enqueueCustom(
  url: string,
  name: string,
  lang: string,
  engine: "piper" | "mms",
  gender: string
): DownloadRecord {
  const base = url.replace(/\.onnx.*$/, "");
  const dest = `custom/${name}.onnx`;
  const sources: ManifestSource[] = [{ url }];
  // piper needs the .onnx.json config; mms needs tokens (vocab.json or -tokens.txt)
  const extraSources: ManifestSource[] =
    engine === "piper"
      ? [{ url: `${url}.json` }]
      : [
          { url: `${base}-tokens.txt` },
          { url: `${pdirname(url)}/vocab.json`, transform: "vocab-to-tokens" as const },
        ];
  const files: ManifestFile[] = [
    { path: dest, size: 0, sha256: "", sources },
    {
      path: engine === "piper" ? `custom/${name}.onnx.json` : `custom/${name}-tokens.txt`,
      size: 0,
      sha256: "",
      sources: extraSources,
    },
  ];
  const rec: DownloadRecord = {
    id: `dl${++dlSeq}`,
    voiceId: name,
    label: `${name} (custom)`,
    auto: false,
    kind: "custom",
    status: "queued",
    files: files.map((f) => ({ path: f.path, size: 0, received: 0, status: "pending", attempts: 0 })),
    spec: files,
    bytesTotal: 0,
    bytesDone: 0,
    queuedAt: Date.now(),
    speedBps: 0,
    etaSec: -1,
    cancelRequested: false,
    custom: { engine, lang, name, gender },
  };
  dlQueue.push(rec);
  pump();
  return rec;
}

function pump(): void {
  const lanes = Math.max(1, Math.min(4, dlSettings.maxConcurrent));
  while (dlSlots.length < lanes && dlQueue.length > 0) {
    const rec = dlQueue.shift()!;
    dlSlots.push(rec);
    rec.status = "downloading";
    rec.startedAt = rec.startedAt ?? Date.now();
    console.log(`[aytu-tts] download start: ${rec.voiceId} (${rec.id}, lane ${dlSlots.length}/${lanes})`);
    runDownload(rec)
      .catch((e) => {
        rec.status = "error";
        rec.error = String(e?.message ?? e);
      })
      .finally(() => {
        rec.finishedAt = Date.now();
        recompute(rec);
        dlHistory.unshift(rec);
        if (dlHistory.length > 30) dlHistory.pop();
        if (rec.status === "done") console.log(`[aytu-tts] download done: ${rec.voiceId} (${((Date.now() - (rec.startedAt ?? Date.now())) / 1000).toFixed(1)}s)`);
        else console.log(`[aytu-tts] download ${rec.status}: ${rec.voiceId} — ${rec.error ?? ""}`);
        const i = dlSlots.indexOf(rec);
        if (i >= 0) dlSlots.splice(i, 1);
        pump();
      });
  }
}

/** vocab.json {"char": id} -> tokens.txt lines (id asc) — mirrors the manifest builder. */
function vocabToTokens(vocabJson: string): Buffer {
  const map = JSON.parse(vocabJson) as Record<string, number>;
  const lines = Object.entries(map)
    .sort((a, b) => a[1] - b[1])
    .map(([ch, id]) => `${ch} ${id}`);
  return Buffer.from(`${lines.join("\n")}\n`, "utf-8");
}

async function fetchSourceTo(
  src: ManifestSource,
  rec: DownloadRecord,
  file: DlFileState,
  onChunk: (n: number) => void
): Promise<{ bytes: Buffer; sha: string; size: number }> {
  const res = await fetch(src.url, { redirect: "follow", signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${src.url.slice(0, 90)}`);
  const total = Number(res.headers.get("content-length") || 0);
  const tmpPath = join(TMP_DIR, `${rec.id}-${file.path.replace(/\//g, "_")}.part`);
  const hash = createHash("sha256");
  const ws = createWriteStream(tmpPath);
  let received = 0;
  const streamStart = Date.now(); // throttle pacing window (dl-settings)
  let lastTick = Date.now();
  let lastBytes = 0;
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  try {
    for (;;) {
      if (rec.cancelRequested) throw Object.assign(new Error("canceled"), { canceled: true });
      const { done, value } = await reader.read();
      if (done) break;
      const buf = Buffer.from(value);
      hash.update(buf);
      if (!ws.write(buf)) await new Promise<void>((r) => ws.once("drain", () => r()));
      received += buf.length;
      file.received = received;
      onChunk(received);
      await pace(received, streamStart); // keep the stream subtle (rate cap)
      // speed EMA (1s window)
      const now = Date.now();
      if (now - lastTick > 700) {
        const dt = (now - lastTick) / 1000;
        const bps = (received - lastBytes) / dt;
        rec.speedBps = rec.speedBps ? rec.speedBps * 0.6 + bps * 0.4 : bps;
        lastTick = now;
        lastBytes = received;
        recompute(rec);
      }
      if (total && received > total * 3) throw new Error("size overflow — aborting");
    }
    await new Promise<void>((r, j) => {
      ws.end(() => r());
      ws.once("error", j);
    });
    let finalBytes: Buffer;
    if (src.transform === "vocab-to-tokens") {
      const raw = readFileSync(tmpPath, "utf-8");
      finalBytes = vocabToTokens(raw);
    } else {
      finalBytes = readFileSync(tmpPath);
    }
    const sha = createHash("sha256").update(finalBytes).digest("hex");
    // write final bytes to the tmp file (transform may change content)
    writeFileSync(tmpPath, finalBytes);
    return { bytes: finalBytes, sha, size: finalBytes.length };
  } catch (e: any) {
    ws.destroy();
    try {
      unlinkSync(tmpPath);
    } catch {}
    throw e;
  }
}

async function runDownload(rec: DownloadRecord): Promise<void> {
  for (let fi = 0; fi < rec.spec.length; fi++) {
    const file = rec.files[fi];
    const spec = rec.spec[fi];
    if (file.status === "done") continue; // retry keeps finished files
    file.status = "active";
    rec.status = "downloading";
    let fileDone = false;
    let lastErr: any;
    // ---- additional fallback route: project-root mirror (/home/z/my-project/voices).
    // Restore locally (sha256-verified, hardlinked when possible) BEFORE any
    // network source is attempted — zero traffic on re-provisioned sandboxes.
    if (mirrorIn(spec.path, spec.sha256 || "")) {
      file.size = statSync(mirrorFile(spec.path)).size;
      file.received = file.size;
      file.status = "done";
      file.lastSource = "root-mirror (/home/z/my-project/voices)";
      file.error = undefined;
      rec.status = "downloading";
      recompute(rec);
      console.log(`[aytu-tts] ${rec.voiceId} ${spec.path}: restored from root mirror (no network)`);
      continue; // this file is finished — next file
    }
    for (let round = 0; round < MAX_ROUNDS && !fileDone; round++) {
      for (const src of spec.sources) {
        if (rec.cancelRequested) {
          rec.status = "canceled";
          return;
        }
        file.attempts++;
        file.lastSource = src.url;
        try {
          rec.status = "downloading"; // bytes are flowing now
          const r = await fetchSourceTo(src, rec, file, () => recompute(rec));
          rec.status = "verifying"; // integrity check of the finished file
          // integrity
          const expect = spec.sha256 || "";
          if (expect && r.sha !== expect) {
            throw new Error(`sha256 mismatch (got ${r.sha.slice(0, 12)}…, want ${expect.slice(0, 12)}…)`);
          }
          if (!expect) {
            // unknown checksum (custom) — accept, note size
            file.size = r.size;
            rec.bytesTotal = rec.files.reduce((n, f) => n + (f.size || 0), 0);
          }
          // move into place
          const dest = join(VOICES_DIR, spec.path);
          mkdirSync(dirname(dest), { recursive: true });
          renameSync(join(TMP_DIR, `${rec.id}-${spec.path.replace(/\//g, "_")}.part`), dest);
          file.size = r.size;
          file.received = r.size;
          file.status = "done";
          file.error = undefined;
          rec.status = "downloading";
          recompute(rec);
          fileDone = true;
          break; // this file is finished — next file
        } catch (e: any) {
          if (e?.canceled) {
            rec.status = "canceled";
            return;
          }
          lastErr = e;
          console.warn(`[aytu-tts] ${rec.voiceId} file ${spec.path} via ${src.url.slice(0, 60)}… failed: ${e?.message ?? e}`);
        }
      }
    }
    if (!fileDone) {
      file.status = "error";
      file.error = String(lastErr?.message ?? lastErr);
      rec.status = "error";
      rec.error = `file ${spec.path}: ${file.error} (${file.attempts} attempts)`;
      return;
    }
  }
  // all files done
  rec.status = "done";
  recompute(rec);

  if (rec.kind === "manifest" && rec.voiceId) {
    // refresh the project-root mirror (additional fallback route) so the
    // next wipe restores this voice with zero network traffic
    for (const s of rec.spec) mirrorOut(s.path);
    // install marker for verified state reporting
    try {
      writeFileSync(
        join(INSTALLED_DIR, `${rec.voiceId}.json`),
        JSON.stringify(
          {
            voiceId: rec.voiceId,
            finishedAt: new Date().toISOString(),
            files: rec.spec.map((s, i) => ({ path: s.path, sha256: s.sha256, verified: !!s.sha256 })),
          },
          null,
          2
        )
      );
    } catch {}
  }

  if (rec.kind === "custom" && rec.custom) {
    const { engine, lang, name, gender } = rec.custom;
    const pathAbs = join(VOICES_DIR, `custom/${name}.onnx`);
    const tokensAbs = join(VOICES_DIR, `custom/${name}-tokens.txt`);
    const jsonAbs = join(VOICES_DIR, `custom/${name}.onnx.json`);
    const cfg: CustomVoice = {
      id: name,
      engine,
      lang,
      name: `${name} (custom)`,
      gender,
      license: "user-provided",
      path: pathAbs,
      installedAt: new Date().toISOString(),
    };
    if (engine === "mms" && existsSync(tokensAbs)) cfg.tokens = tokensAbs;
    if (engine === "piper" && existsSync(jsonAbs)) cfg.tokens = jsonAbs; // piper config via same field
    customVoices.set(name, cfg);
    persistCustom();
  }
}

function findDl(id: string): DownloadRecord | undefined {
  return (
    dlSlots.find((d) => d.id === id) ??
    dlQueue.find((d) => d.id === id) ??
    dlHistory.find((d) => d.id === id)
  );
}
function voiceDownloading(id: string): DownloadRecord | undefined {
  return (
    dlSlots.find((d) => d.voiceId === id && d.status !== "error" && d.status !== "canceled") ??
    dlQueue.find((d) => d.voiceId === id)
  );
}

/** Install state for /api/models. */
function voiceInstallState(id: string): {
  status: "installed" | "missing" | "queued" | "downloading" | "error";
  verified?: boolean;
  downloadId?: string;
  error?: string;
} {
  const dl = voiceDownloading(id);
  if (dl) return { status: dl.status === "queued" ? "queued" : "downloading", downloadId: dl.id };
  const failed = dlHistory.find((d) => d.voiceId === id && (d.status === "error" || d.status === "canceled"));
  const v = manifestById.get(id);
  if (v) {
    const filesOk = v.files.every((f) => existsSync(join(VOICES_DIR, f.path)));
    if (filesOk) {
      const marker = existsSync(join(INSTALLED_DIR, `${id}.json`));
      return { status: "installed", verified: marker };
    }
  }
  if (failed && !v) return { status: "error", downloadId: failed.id, error: failed.error };
  if (failed && v) return { status: "missing", downloadId: failed.id, error: failed.error };
  return { status: "missing" };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function countCache(): number {
  try {
    return readdirSync(CACHE_DIR).filter((f) => f.endsWith(".wav")).length;
  } catch {
    return 0;
  }
}

function jsonReply(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// ---------------------------------------------------------------------------
// Public API docs (OpenAPI 3.0 + Swagger UI) — GET /api/docs, /api/openapi.json
// ---------------------------------------------------------------------------

const TTS_OPENAPI = {
  openapi: "3.0.3",
  info: {
    title: "AYTU Voice API",
    version: "1.4.0",
    description:
      "Standalone Kazakh/Russian/Uzbek speech-synthesis service behind AYTU+.\n\n" +
      "Runs 9 local voice models (Piper + Facebook MMS, no GPU) with a disk WAV cache, " +
      "sha256-verified model downloads from three independent mirrors (HuggingFace → " +
      "GitHub Release → R2), dynamic registration of ANY user-provided .onnx voice and " +
      "background auto-download. Self-hostable in one command — see the repository " +
      "`selfhost/` folder (Node 18+, Python optional).",
    license: { name: "MIT", url: "https://github.com/emixor/aytu/blob/main/LICENSE" },
  },
  servers: [{ url: "/", description: "This service" }],
  tags: [
    { name: "Core", description: "Health and voices" },
    { name: "Synthesis", description: "Text to speech" },
    { name: "Model manager", description: "Install / monitor / remove voice models" },
  ],
  paths: {
    "/api/health": {
      get: {
        tags: ["Core"],
        summary: "Health check",
        description: "Reports python deps state, installed/manifest voice counts, active downloads and cache size.",
        responses: { "200": { description: "OK", content: { "application/json": { schema: { type: "object" } } } } },
      },
    },
    "/api/voices": {
      get: {
        tags: ["Core"],
        summary: "List installed voices (per language)",
        responses: { "200": { description: "Voice map", content: { "application/json": { schema: { type: "object" } } } } },
      },
    },
    "/api/synthesize": {
      post: {
        tags: ["Synthesis"],
        summary: "Synthesize speech",
        description:
          "Returns `audio/wav`. When the requested voice is not installed yet, responds " +
          "`202 {downloading:true, downloadId}` and installs it in the background from the " +
          "3-source manifest; retry after polling /api/downloads.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["text", "voice"],
                properties: {
                  text: { type: "string", maxLength: 1000, example: "Сәлем! Менің атым Ануар." },
                  voice: { type: "string", example: "kk-issai", description: "Voice id — see /api/voices" },
                  speed: { type: "number", minimum: 0.5, maximum: 1.5, example: 1 },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Audio",
            headers: {
              "X-Aytu-Key": { schema: { type: "string" }, description: "Cache key" },
              "X-Aytu-Duration": { schema: { type: "number" }, description: "Seconds" },
              "X-Aytu-Speed-Mode": { schema: { type: "string", enum: ["server", "client"] } },
            },
            content: { "audio/wav": { schema: { type: "string", format: "binary" } } },
          },
          "202": { description: "Voice is downloading — poll /api/downloads, then retry" },
          "400": { description: "Validation error" },
          "503": { description: "Engine unavailable (deps installing)" },
        },
      },
    },
    "/api/models": {
      get: { tags: ["Model manager"], summary: "Manifest + live install state per voice", responses: { "200": { description: "Models" } } },
    },
    "/api/models/install": {
      post: {
        tags: ["Model manager"],
        summary: "Install voices",
        description:
          "`{id}` / `{ids:[...]}` install manifest voices; `{url, name, lang, engine}` installs ANY " +
          "user-provided .onnx (piper: sibling .onnx.json; mms: -tokens.txt or vocab.json).",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  id: { type: "string", example: "kk-issai" },
                  ids: { type: "array", items: { type: "string" } },
                  url: { type: "string" },
                  name: { type: "string", pattern: "^[a-z][a-z0-9-]{1,30}$" },
                  lang: { type: "string", enum: ["kk", "ru", "uz"] },
                  engine: { type: "string", enum: ["piper", "mms"] },
                },
              },
            },
          },
        },
        responses: { "200": { description: "Queued" } },
      },
    },
    "/api/models/uninstall": {
      post: { tags: ["Model manager"], summary: "Uninstall a voice", requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { id: { type: "string" } } } } } }, responses: { "200": { description: "Removed" } } },
    },
    "/api/downloads": {
      get: { tags: ["Model manager"], summary: "Download progress (active + queue + history)", responses: { "200": { description: "State" } } },
    },
    "/api/downloads/cancel": {
      post: { tags: ["Model manager"], summary: "Cancel a download", requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { id: { type: "string" } } } } } }, responses: { "200": { description: "Canceled" } } },
    },
    "/api/downloads/retry": {
      post: { tags: ["Model manager"], summary: "Retry a failed download", requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { id: { type: "string" } } } } } }, responses: { "200": { description: "Requeued" } } },
    },
  },
} as const;

function swaggerHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AYTU Voice API — Docs</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui.css" />
<style>
  body { margin: 0; background: #fafaf9; }
  .topbar { display: none; }
  #h { font-family: ui-sans-serif, system-ui, sans-serif; background: #1c1917; color: #fff; padding: 14px 20px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; }
  #h h1 { font-size: 17px; font-weight: 800; margin: 0; }
  #h .hl { color: #10b981; }
  #h nav { margin-left: auto; display: flex; gap: 14px; font-size: 12.5px; font-weight: 600; }
  #h a { color: #d6d3d1; text-decoration: none; }
  #swagger { max-width: 1280px; margin: 0 auto; padding: 0 12px 48px; }
</style>
</head>
<body>
<header id="h">
  <h1>AYTU <span class="hl">Voice API</span></h1>
  <span style="font-size:12px;color:#a8a29e">9 local voices · Kazakh / Russian / Uzbek · MIT</span>
  <nav><a href="/api/health">Health</a><a href="/api/openapi.json">openapi.json</a><a href="https://github.com/emixor/aytu">GitHub</a></nav>
</header>
<div id="swagger"></div>
<script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-bundle.js" crossorigin></script>
<script>
  (function () {
    if (!window.SwaggerUIBundle) return;
    window.SwaggerUIBundle({ url: '/api/openapi.json', dom_id: '#swagger', deepLinking: true, docExpansion: 'list', tryItOutEnabled: true });
  })();
</script>
</body>
</html>`;
}

function wavReply(path: string): Response {
  const bytes = Bun.file(path);
  return new Response(bytes, {
    headers: {
      "Content-Type": "audio/wav",
      "Content-Length": String(statSync(path).size),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

const VOICE_LANG_ALIASES: Record<string, string> = {
  kk: "kk-issai",
  ru: "ru-irina",
  uz: "uz-mms",
};

function allVoiceIds(): string[] {
  return [...manifestById.keys(), ...customVoices.keys()];
}

// ---------------------------------------------------------------------------
// HTTP server
// ---------------------------------------------------------------------------

const server = Bun.serve({
  port: PORT,
  async fetch(req): Promise<Response> {
    const url = new URL(req.url);
    const route = `${req.method} ${url.pathname}`;

    if (req.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders() });
    }

    try {
      if (route === "GET /api/openapi.json" || route === "GET /api/openapi") {
        return jsonReply(TTS_OPENAPI);
      }

      if (route === "GET /api/docs" || route === "GET /docs") {
        return new Response(swaggerHtml(), {
          headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders() },
        });
      }

      if (route === "GET /api/health") {
        const pong = await askWorker({ action: "ping" }, 10_000);
        return jsonReply({
          ok: true,
          service: "aytu-tts",
          port: PORT,
          deps: depsState,
          depsError: depsError || undefined,
          python: pythonBin || undefined,
          manifestVoices: MANIFEST.voices.length,
          installedVoices: MANIFEST.voices.filter((v) => voiceInstallState(v.id).status === "installed").length,
          mirrorVoices: mirrorCount(),
          mirrorDir: MIRROR_VOICES_DIR,
          customVoices: customVoices.size,
          activeDownload: dlSlots[0] ? publicDl(dlSlots[0]) : null,
          queuedDownloads: dlQueue.length,
          ...pong,
          cacheCount: countCache(),
        });
      }

      if (route === "GET /api/voices") {
        const resp = await askWorker({ action: "voices" }, 10_000);
        // include custom voices the worker doesn't know yet
        const voices = (resp.voices ?? {}) as Record<string, any>;
        for (const [id, c] of customVoices) {
          if (!voices[id]) {
            voices[id] = {
              engine: c.engine,
              lang: c.lang,
              name: c.name,
              gender: c.gender,
              license: c.license,
              available: existsSync(c.path) && (!c.tokens || existsSync(c.tokens)),
            };
          }
        }
        return jsonReply({ ...resp, voices });
      }

      if (route === "GET /api/models") {
        return jsonReply({
          ok: true,
          manifest: {
            version: MANIFEST.version,
            generatedAt: MANIFEST.generatedAt,
            r2Base: MANIFEST.r2Base,
            ghBase: MANIFEST.ghBase,
          },
          voices: MANIFEST.voices.map((v) => ({ ...v, state: voiceInstallState(v.id) })),
          custom: [...customVoices.values()].map((c) => ({
            id: c.id,
            engine: c.engine,
            lang: c.lang,
            name: c.name,
            gender: c.gender,
            license: c.license,
            state: { status: "installed" as const, verified: false },
          })),
        });
      }

      if (route === "POST /api/models/install") {
        const body = await req.json().catch(() => ({}));
        // bulk: {ids: [...]}
        if (Array.isArray(body?.ids)) {
          const out: any[] = [];
          for (const id of body.ids) {
            const v = manifestById.get(String(id));
            if (!v) continue;
            if (voiceInstallState(v.id).status === "installed") continue;
            const existing = voiceDownloading(v.id);
            out.push(existing ? publicDl(existing) : publicDl(enqueueManifestVoice(v, false)));
          }
          return jsonReply({ ok: true, downloads: out });
        }
        // custom: {url, name, lang, engine, gender?}
        if (body?.url && body?.name) {
          const url = String(body.url).trim();
          const name = String(body.name).trim().toLowerCase();
          const engine = body.engine === "mms" ? "mms" : body.engine === "piper" ? "piper" : "";
          const lang = String(body.lang || "kk").toLowerCase();
          if (!/^https?:\/\//.test(url)) return jsonReply({ ok: false, error: "url must be http(s)" }, 400);
          if (!/^[a-z][a-z0-9-]{1,30}$/.test(name))
            return jsonReply({ ok: false, error: "name must be a slug like my-kk-voice" }, 400);
          if (!engine) return jsonReply({ ok: false, error: "engine must be piper or mms" }, 400);
          if (!url.toLowerCase().endsWith(".onnx"))
            return jsonReply({ ok: false, error: "url must point to an .onnx file" }, 400);
          if (manifestById.has(name) || customVoices.has(name))
            return jsonReply({ ok: false, error: `voice id "${name}" already exists` }, 409);
          const rec = enqueueCustom(url, name, lang, engine, String(body.gender || "female"));
          return jsonReply({ ok: true, download: publicDl(rec) }, 202);
        }
        // single: {id}
        const v = manifestById.get(String(body?.id ?? ""));
        if (!v) return jsonReply({ ok: false, error: "unknown voice id" }, 404);
        const st = voiceInstallState(v.id);
        if (st.status === "installed") return jsonReply({ ok: true, alreadyInstalled: true, voice: v.id });
        const existing = voiceDownloading(v.id);
        if (existing) return jsonReply({ ok: true, alreadyQueued: true, download: publicDl(existing) });
        const rec = enqueueManifestVoice(v, !!body?.auto);
        return jsonReply({ ok: true, download: publicDl(rec) }, 202);
      }

      if (route === "POST /api/models/uninstall") {
        const body = await req.json().catch(() => ({}));
        const id = String(body?.id ?? "");
        if (!id) return jsonReply({ ok: false, error: "id required" }, 400);
        // custom voice: drop entry + files
        if (customVoices.has(id)) {
          const c = customVoices.get(id)!;
          for (const p of [c.path, c.tokens].filter(Boolean) as string[]) {
            try {
              unlinkSync(p);
            } catch {}
          }
          customVoices.delete(id);
          persistCustom();
          return jsonReply({ ok: true, uninstalled: id, kind: "custom" });
        }
        // manifest voice: remove files + install marker (state -> missing)
        const v = manifestById.get(id);
        if (!v) return jsonReply({ ok: false, error: "unknown voice id" }, 404);
        let removed = 0;
        for (const f of v.files) {
          const p = join(VOICES_DIR, f.path);
          try {
            unlinkSync(p);
            removed++;
          } catch {}
        }
        try {
          unlinkSync(join(INSTALLED_DIR, `${id}.json`));
        } catch {}
        // cancel an in-flight download for this voice, if any
        const dl = voiceDownloading(id);
        if (dl) {
          dl.cancelRequested = true;
          const qi = dlQueue.indexOf(dl);
          if (qi >= 0) {
            dlQueue.splice(qi, 1);
            dl.status = "canceled";
            dl.finishedAt = Date.now();
          }
        }
        // drop from history so it doesn't shadow the fresh "missing" state
        const hi = dlHistory.findIndex((h) => h.voiceId === id);
        if (hi >= 0) dlHistory.splice(hi, 1);
        return jsonReply({ ok: true, uninstalled: id, kind: "manifest", filesRemoved: removed });
      }

      if (route === "GET /api/downloads") {
        return jsonReply({
          ok: true,
          active: dlSlots[0] ? publicDl(dlSlots[0]) : null,
          activeAll: dlSlots.map(publicDl),
          queue: dlQueue.map(publicDl),
          history: dlHistory.slice(0, 20).map(publicDl),
        });
      }

      if (route === "GET /api/downloads/settings") {
        return jsonReply({ ok: true, settings: { ...dlSettings } });
      }

      if (route === "POST /api/downloads/settings") {
        const body = await req.json().catch(() => ({}));
        if (body?.reset) return jsonReply({ ok: true, settings: resetSettings(), reset: true });
        const next = updateSettings({
          ...(Number.isFinite(Number(body?.maxConcurrent)) ? { maxConcurrent: Number(body.maxConcurrent) } : {}),
          ...(Number.isFinite(Number(body?.rateLimitKBps)) ? { rateLimitKBps: Number(body.rateLimitKBps) } : {}),
          ...(typeof body?.autoDownload === "boolean" ? { autoDownload: body.autoDownload } : {}),
        });
        return jsonReply({ ok: true, settings: next });
      }

      if (route === "POST /api/downloads/cancel") {
        const body = await req.json().catch(() => ({}));
        const rec = findDl(String(body?.id ?? ""));
        if (!rec) return jsonReply({ ok: false, error: "download not found" }, 404);
        if (rec.status === "done") return jsonReply({ ok: false, error: "already done" }, 409);
        if (dlSlots.includes(rec)) {
          rec.cancelRequested = true;
          return jsonReply({ ok: true, canceling: rec.id });
        }
        const i = dlQueue.indexOf(rec);
        if (i >= 0) {
          dlQueue.splice(i, 1);
          rec.status = "canceled";
          rec.finishedAt = Date.now();
          dlHistory.unshift(rec);
          return jsonReply({ ok: true, canceled: rec.id });
        }
        return jsonReply({ ok: false, error: "cannot cancel" }, 409);
      }

      if (route === "POST /api/downloads/retry") {
        const body = await req.json().catch(() => ({}));
        const rec = findDl(String(body?.id ?? ""));
        if (!rec) return jsonReply({ ok: false, error: "download not found" }, 404);
        if (rec.status !== "error" && rec.status !== "canceled")
          return jsonReply({ ok: false, error: "only failed/canceled downloads can be retried" }, 409);
        // reset unfinished files
        for (const f of rec.files) {
          if (f.status !== "done") {
            f.status = "pending";
            f.received = 0;
            f.attempts = 0;
            f.error = undefined;
          }
        }
        rec.status = "queued";
        rec.error = undefined;
        rec.cancelRequested = false;
        rec.queuedAt = Date.now();
        dlQueue.push(rec);
        pump();
        return jsonReply({ ok: true, requeued: rec.id });
      }

      if (route === "POST /api/synthesize") {
        const body = await req.json().catch(() => ({}));
        const text = String(body?.text ?? "").trim();
        let voice = String(body?.voice ?? "").trim();
        const speed = Number(body?.speed ?? 1.0);
        if (!text) return jsonReply({ ok: false, error: "text is required" }, 400);
        if (text.length > 500) return jsonReply({ ok: false, error: "text too long" }, 400);
        if (!voice && VOICE_LANG_ALIASES[body?.lang]) voice = VOICE_LANG_ALIASES[body.lang];
        if (!voice) voice = "kk-issai";

        // ---- auto-install: manifest voice missing -> background download + 202.
        // Download settings gate: autoDownload=false never spends bandwidth —
        // the caller's engine chain voices the phrase via node/remote/cloud
        // engines until the model is installed manually.
        const mv = manifestById.get(voice);
        if (mv && voiceInstallState(voice).status !== "installed") {
          if (!dlSettings.autoDownload) {
            return jsonReply(
              {
                ok: false,
                voice,
                error: `voice "${voice}" is not installed — auto-download is off (download settings)`,
              },
              503
            );
          }
          const dl = voiceDownloading(voice) ?? enqueueManifestVoice(mv, true);
          return jsonReply(
            {
              ok: false,
              downloading: true,
              downloadId: dl.id,
              voice,
              label: mv.name,
              percent: dl ? Math.round((dl.bytesDone / Math.max(1, dl.bytesTotal)) * 100) : 0,
              error: `voice "${voice}" is not installed — automatic background download started`,
            },
            202
          );
        }
        // custom voice: attach engine/path so the worker can load it dynamically
        const wreq: Record<string, unknown> = { action: "synthesize", text, voice, speed };
        const cv = customVoices.get(voice);
        if (cv) {
          wreq.engine = cv.engine;
          wreq.path = cv.path;
          if (cv.tokens) wreq.tokens = cv.tokens;
          wreq.lang = cv.lang;
          wreq.name = cv.name;
        }
        const resp = await askWorker(wreq);
        if (!resp.ok) {
          const status = resp.deps === "installing" ? 503 : 500;
          return jsonReply(resp, status);
        }
        return new Response(Bun.file(resp.path), {
          headers: {
            "Content-Type": "audio/wav",
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Aytu-Key": resp.key,
            "X-Aytu-Duration": String(resp.duration ?? 0),
            "X-Aytu-Sample-Rate": String(resp.sampleRate ?? 0),
            "X-Aytu-Speed-Mode": String(resp.speedMode ?? "server"),
            ...corsHeaders(),
          },
        });
      }

      // GET /api/audio/:key — serve cached audio
      const audioMatch = url.pathname.match(/^\/api\/audio\/([a-f0-9]{64})$/);
      if (audioMatch && req.method === "GET") {
        const p = join(CACHE_DIR, `${audioMatch[1]}.wav`);
        if (existsSync(p)) return wavReply(p);
        return jsonReply({ ok: false, error: "not found" }, 404);
      }

      return jsonReply({ ok: false, error: `no route ${route}` }, 404);
    } catch (e) {
      console.error("[aytu-tts] error:", e);
      return jsonReply({ ok: false, error: String(e) }, 500);
    }
  },
});

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

console.log(`[aytu-tts] listening on http://localhost:${PORT}`);
console.log(`[aytu-tts] voices dir: ${VOICES_DIR} (manifest: ${MANIFEST.voices.length} voices)`);
console.log(`[aytu-tts] root mirror: ${MIRROR_VOICES_DIR} (${mirrorCount()} manifest files present — additional fallback route)`);

// boot sequence: resolve python deps (auto-repair), then warm the worker
ensureDeps().then(() => {
  if (depsState === "ready") {
    startWorker();
    askWorker({ action: "ping" }, 30_000).then((r) => {
      console.log("[aytu-tts] boot ping:", JSON.stringify(r));
    });
  } else {
    console.error(`[aytu-tts] boot with deps=${depsState}: ${depsError}`);
  }
});

export default server;
