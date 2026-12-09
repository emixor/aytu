#!/usr/bin/env node
/**
 * AYTU+ self-hosted TTS API — one file, zero build, NO PYTHON REQUIRED.
 *
 * Run:     node server.mjs          (or: bun server.mjs)
 * Default: http://localhost:3031
 *
 * Engines:
 *   - node   : MMS voices (Kazakh kk-mms, Uzbek uz-mms) via onnxruntime-web
 *              wasm — works everywhere, no Python. (npm install onnxruntime-web)
 *   - python : Piper voices (kk-issai high, ru-*) via the optional Python
 *              worker (piper-tts). Enabled automatically when a python with
 *              `import piper` is found; otherwise those voices are simply
 *              marked unavailable.
 *
 * Voices are auto-downloaded (sha256-verified) from the GitHub Release mirror /
 * HuggingFace on first use — the same manifest the main app uses.
 *
 * Protocol (identical to the built-in aytu-tts mini-service — the AYTU app
 * can point "Custom TTS API" straight at this server):
 *   GET  /                     landing page (status + quickstart)
 *   GET  /api/health           { ok, service, node, python, voices }
 *   GET  /api/voices           { ok, voices: { id: {...meta, available} } }
 *   GET  /api/models           manifest + live install state
 *   POST /api/models/install   { id } | { url, name, lang, engine }  (custom voice)
 *   POST /api/synthesize       { text, voice, speed } -> audio/wav
 *                              (missing voice -> 202 { downloading, downloadId })
 *   GET  /api/downloads        { active, queue, history }
 *   POST /api/downloads/cancel { id }
 *   GET  /api/audio/:key       cached wav by key
 */

import { createHash } from "node:crypto";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || process.env.AYTU_PORT || 3031);
const VOICES_DIR = join(__dirname, "voices");
const CACHE_DIR = join(__dirname, "cache");
const TMP_DIR = join(VOICES_DIR, ".tmp");
mkdirSync(VOICES_DIR, { recursive: true });
mkdirSync(CACHE_DIR, { recursive: true });
mkdirSync(TMP_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Manifest (same file the main app uses; standalone copy included)
// ---------------------------------------------------------------------------

function loadManifest() {
  for (const p of [join(__dirname, "voices.json"), join(__dirname, "..", "mini-services", "aytu-tts", "voices.json")]) {
    try {
      const m = JSON.parse(readFileSync(p, "utf-8"));
      if (m && Array.isArray(m.voices)) return m;
    } catch {
      /* next */
    }
  }
  return { version: 0, voices: [] };
}
const MANIFEST = loadManifest();
const manifestById = new Map(MANIFEST.voices.map((v) => [v.id, v]));

// custom voices (installed from user URLs; persisted in voices/custom.json)
const customVoices = new Map();
const CUSTOM_JSON = join(VOICES_DIR, "custom.json");
try {
  const raw = JSON.parse(readFileSync(CUSTOM_JSON, "utf-8"));
  for (const [id, v] of Object.entries(raw)) if (existsSync(v.path)) customVoices.set(id, v);
} catch {
  /* none yet */
}
function persistCustom() {
  const o = {};
  for (const [k, v] of customVoices) o[k] = v;
  try {
    writeFileSync(CUSTOM_JSON, JSON.stringify(o, null, 2));
  } catch {
    /* best effort */
  }
}

// ---------------------------------------------------------------------------
// Node engine (onnxruntime-web, no Python)
// ---------------------------------------------------------------------------

let ortChoice; // { mod, kind: 'native' | 'wasm' }
async function getOrt() {
  if (ortChoice !== undefined) return ortChoice;
  // 1) native — memory-efficient (277MB), fast (0.4s/synth)
  try {
    const mod = await import("onnxruntime-node");
    const m = mod.default ?? mod;
    ortChoice = { mod: m, kind: "native" };
    return ortChoice;
  } catch {
    /* optional dependency — fall back to wasm */
  }
  // 2) wasm — no native binary needed (~1GB RAM)
  try {
    const mod = await import("onnxruntime-web");
    const m = mod.default ?? mod;
    m.env.wasm.numThreads = 1;
    m.env.wasm.simd = true;
    ortChoice = { mod: m, kind: "wasm" };
    return ortChoice;
  } catch {
    ortChoice = null;
    return null;
  }
}
let nodeReadyFlag = false;
function nodeReady() {
  return nodeReadyFlag;
}

const sessionLru = new Map(); // voiceId -> Promise<session>
const tokenMaps = new Map(); // voiceId -> Map<char, id>

function voiceModelPaths(voice) {
  const onnxF = voice.files.find((f) => f.path.endsWith(".onnx"));
  const tokF = voice.files.find((f) => !f.path.endsWith(".onnx"));
  return {
    onnx: join(VOICES_DIR, onnxF.path),
    tokens: tokF ? join(VOICES_DIR, tokF.path) : join(VOICES_DIR, onnxF.path.replace(/\.onnx$/, "-tokens.txt")),
  };
}

async function getNodeSession(voiceId) {
  if (sessionLru.has(voiceId)) {
    const s = sessionLru.get(voiceId);
    sessionLru.delete(voiceId);
    sessionLru.set(voiceId, s);
    return s;
  }
  const voice = manifestById.get(voiceId) || customVoices.get(voiceId);
  if (!voice) throw new Error(`unknown voice ${voiceId}`);
  const { onnx, tokens } = voiceModelPaths(voice);
  if (!existsSync(onnx) || !existsSync(tokens)) throw new Error(`model files missing for ${voiceId}`);
  const map = new Map();
  for (const line of readFileSync(tokens, "utf-8").split("\n")) {
    const parts = line.split(" ");
    if (parts.length === 2) map.set(parts[0], parseInt(parts[1], 10));
  }
  const ort = await getOrt();
  if (!ort) throw new Error("no TTS runtime installed (npm install onnxruntime-node)");
  const kind = ort.kind;
  const p = ort.mod.InferenceSession.create(
    onnx,
    kind === "native" ? { executionProviders: ["cpu"] } : { executionProviders: ["wasm"], graphOptimizationLevel: "all" }
  );
  sessionLru.set(voiceId, p);
  tokenMaps.set(voiceId, map);
  while (sessionLru.size > (kind === "native" ? 2 : 1)) {
    const oldest = sessionLru.keys().next().value;
    sessionLru.delete(oldest);
    tokenMaps.delete(oldest);
  }
  return p;
}

const LATIN_TO_CYRILLIC = [
  ["yo", "ё"], ["yu", "ю"], ["ya", "я"], ["ts", "ц"], ["ch", "ч"], ["sh", "ш"],
  ["g`", "ғ"], ["o`", "ў"], ["a", "а"], ["b", "б"], ["d", "д"], ["e", "е"],
  ["f", "ф"], ["g", "г"], ["h", "ҳ"], ["i", "и"], ["j", "ж"], ["k", "к"],
  ["l", "л"], ["m", "м"], ["n", "н"], ["o", "о"], ["p", "п"], ["q", "қ"],
  ["r", "р"], ["s", "с"], ["t", "т"], ["u", "у"], ["v", "в"], ["x", "х"],
  ["y", "й"], ["z", "з"], ["'", "ъ"], ["’", "ъ"],
];
function uzLatinToCyrillic(text) {
  let t = text.toLowerCase();
  for (const [lat, cyr] of LATIN_TO_CYRILLIC) t = t.split(lat).join(cyr);
  return t;
}

function wavFromPcm16(pcm, sampleRate) {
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

/** Node MMS synthesis (dual schema — mirrors the app's tts-node.ts). */
async function synthNode(text, voiceId, speed) {
  const voice = manifestById.get(voiceId) || customVoices.get(voiceId);
  if (!voice) throw new Error(`unknown voice ${voiceId}`);
  const session = await getNodeSession(voiceId);
  const tokens = tokenMaps.get(voiceId);
  const ort = (await getOrt()).mod;

  let normalized = text.replace(/\s+/g, " ").trim();
  if (voice.lang === "uz") normalized = uzLatinToCyrillic(normalized);

  const inputNames = new Set(Array.from(session.inputNames).map(String));
  let speedMode = "client";
  let samples;

  if (inputNames.has("x")) {
    speedMode = "server";
    const ids = [];
    const chars = normalized.split("");
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      if (c === " ") ids.push(tokens.get(" ") ?? 44);
      else if (tokens.has(c)) ids.push(tokens.get(c));
      else continue;
      if (i < chars.length - 1) ids.push(0);
    }
    if (!ids.length) throw new Error("empty token sequence");
    const out = await session.run({
      x: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      x_length: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
      noise_scale: new ort.Tensor("float32", new Float32Array([0.667]), [1]),
      length_scale: new ort.Tensor("float32", new Float32Array([1 / speed]), [1]),
      noise_scale_w: new ort.Tensor("float32", new Float32Array([0.8]), [1]),
    });
    const first = out[Array.from(session.outputNames)[0]];
    samples = Float32Array.from(Array.isArray(first.data) ? first.data[0] : first.data);
  } else {
    const ids = [];
    for (const c of normalized) if (tokens.has(c)) ids.push(tokens.get(c));
    if (!ids.length) throw new Error("empty token sequence");
    const out = await session.run({
      input_ids: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      attention_mask: new ort.Tensor("int64", BigInt64Array.from(ids.map(() => BigInt(1))), [1, ids.length]),
    });
    const first = out[Array.from(session.outputNames)[0]];
    samples = Float32Array.from(Array.isArray(first.data) ? first.data[0] : first.data);
  }

  const tail = Math.round(0.15 * 16000);
  const pcm = Buffer.alloc((samples.length + tail) * 2);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    pcm.writeInt16LE(Math.round(s * 32767), i * 2);
  }
  return { wav: wavFromPcm16(pcm, 16000), duration: pcm.length / 2 / 16000, sampleRate: 16000, speedMode };
}

// ---------------------------------------------------------------------------
// Python engine (optional — persistent worker.py subprocess)
// ---------------------------------------------------------------------------

let pyWorker = null;
let pythonInfo = { available: false, bin: null, note: "" };
let pyCallSeq = 0;

function tryPython(bin) {
  return new Promise((resolve) => {
    if (!bin) return resolve(false);
    const p = spawn(bin, ["-c", "import piper, onnxruntime, numpy"], { stdio: "ignore" });
    p.on("error", () => resolve(false));
    p.on("exit", (code) => resolve(code === 0));
  });
}

async function detectPython() {
  if (process.env.AYTU_NO_PYTHON === "1") {
    pythonInfo = { available: false, bin: null, note: "disabled (AYTU_NO_PYTHON=1)" };
    return;
  }
  const candidates = [
    process.env.AYTU_PYTHON,
    join(__dirname, "pyvenv/bin/python"),
    join(__dirname, ".venv/bin/python"),
    "python3",
    "python",
  ].filter(Boolean);
  for (const c of candidates) {
    if (await tryPython(c)) {
      pythonInfo = { available: true, bin: c, note: "piper-tts ready" };
      return;
    }
  }
  pythonInfo = {
    available: false,
    bin: null,
    note: "optional — pip install piper-tts onnxruntime numpy enables the piper voices",
  };
}

async function startPyWorker() {
  await detectPython();
  if (!pythonInfo.available) return;
  const workerPath = [join(__dirname, "worker.py"), join(__dirname, "..", "mini-services", "aytu-tts", "worker.py")].find((p) =>
    existsSync(p)
  );
  if (!workerPath) {
    pythonInfo.note = "worker.py not found — piper voices disabled";
    pythonInfo.available = false;
    return;
  }
  pyWorker = spawn(pythonInfo.bin, [workerPath], {
    env: { ...process.env, AYTU_VOICES: VOICES_DIR, AYTU_TTS_CACHE: CACHE_DIR },
    stdio: ["pipe", "pipe", "inherit"],
  });
  pyWorker.stdout.setEncoding("utf-8");
  pyWorker.on("exit", () => {
    pyWorker = null;
  });
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 8000);
    pyWorker.stdout.once("data", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function callPython(req) {
  return new Promise((resolve, reject) => {
    if (!pyWorker) return reject(new Error("python engine unavailable"));
    const timer = setTimeout(() => reject(new Error("python worker timeout")), 120000);
    const id = `c${++pyCallSeq}`;
    const onData = (chunk) => {
      for (const line of chunk.split("\n")) {
        if (!line.trim()) continue;
        try {
          const resp = JSON.parse(line);
          if (resp.id === id) {
            clearTimeout(timer);
            pyWorker.stdout.off("data", onData);
            resolve(resp);
          }
        } catch {
          /* not json */
        }
      }
    };
    pyWorker.stdout.on("data", onData);
    pyWorker.stdin.write(JSON.stringify({ ...req, id }) + "\n");
  });
}

// ---------------------------------------------------------------------------
// Downloads (sequential queue, sha256 verified, atomic rename)
// ---------------------------------------------------------------------------

let activeDownload = null;
const downloadQueue = [];
const downloadHistory = [];
const downloadCancel = new Set();

function filesPresent(voice) {
  if (customVoices.has(voice.id)) return true;
  return voice.files.every((f) => {
    const p = join(VOICES_DIR, f.path);
    return existsSync(p) && statSync(p).size === f.size;
  });
}

async function downloadFile(file, rec, onChunk) {
  const dest = join(VOICES_DIR, file.path);
  mkdirSync(dirname(dest), { recursive: true });
  const tmp = join(TMP_DIR, `${rec.id}-${file.path.replace(/\//g, "_")}.part`);
  for (const src of file.sources) {
    try {
      const res = await fetch(src.url, { redirect: "follow", signal: AbortSignal.timeout(300000) });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const hash = createHash("sha256");
      const chunks = [];
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          hash.update(value);
          chunks.push(Buffer.from(value));
          onChunk(value.length);
        }
      }
      let bytes = Buffer.concat(chunks);
      if (src.transform === "vocab-to-tokens") {
        const map = JSON.parse(bytes.toString("utf-8"));
        const lines = Object.entries(map).sort((a, b) => a[1] - b[1]).map(([ch, id]) => `${ch} ${id}`);
        bytes = Buffer.from(`${lines.join("\n")}\n`, "utf-8");
      }
      if (file.sha256 && hash.digest("hex") !== file.sha256) throw new Error("sha256 mismatch");
      writeFileSync(tmp, bytes);
      renameSync(tmp, dest);
      return true;
    } catch {
      try {
        unlinkSync(tmp);
      } catch {
        /* ok */
      }
    }
  }
  return false;
}

function runDownload(voice) {
  const rec = {
    id: `dl-${Date.now().toString(36)}`,
    voice: voice.id,
    label: voice.name,
    state: "queued",
    percent: 0,
    receivedBytes: 0,
    totalBytes: voice.files.reduce((a, f) => a + f.size, 0),
    startedAt: new Date().toISOString(),
  };
  downloadQueue.push(rec);
  processQueue();
  return rec;
}

async function processQueue() {
  if (activeDownload || !downloadQueue.length) return;
  activeDownload = downloadQueue.shift();
  const rec = activeDownload;
  const voice = manifestById.get(rec.voice);
  if (!voice) {
    rec.state = "error";
    rec.error = "unknown voice";
    downloadHistory.unshift(rec);
    activeDownload = null;
    processQueue();
    return;
  }
  rec.state = "downloading";
  let ok = true;
  for (const f of voice.files) {
    if (downloadCancel.has(rec.id)) {
      ok = false;
      break;
    }
    const got = await downloadFile(f, rec, (n) => {
      rec.receivedBytes += n;
      rec.percent = Math.min(99, Math.round((rec.receivedBytes / Math.max(1, rec.totalBytes)) * 100));
    });
    if (!got) {
      ok = false;
      break;
    }
  }
  if (downloadCancel.has(rec.id)) {
    rec.state = "canceled";
    downloadCancel.delete(rec.id);
  } else {
    rec.state = ok ? "installed" : "error";
    rec.percent = ok ? 100 : rec.percent;
  }
  rec.finishedAt = new Date().toISOString();
  downloadHistory.unshift(rec);
  if (downloadHistory.length > 30) downloadHistory.pop();
  activeDownload = null;
  processQueue();
}

// ---------------------------------------------------------------------------
// Voice registry / synthesis dispatch
// ---------------------------------------------------------------------------

function allVoices() {
  const out = {};
  for (const v of MANIFEST.voices) {
    const present = filesPresent(v);
    const engineReady = v.engine === "mms" ? nodeReady() : pythonInfo.available;
    out[v.id] = {
      engine: v.engine,
      lang: v.lang,
      name: v.name,
      gender: v.gender,
      license: v.license ?? "",
      available: present && engineReady,
    };
  }
  for (const [id, v] of customVoices) {
    out[id] = {
      engine: v.engine,
      lang: v.lang,
      name: v.name,
      gender: v.gender,
      license: v.license ?? "custom (user-provided)",
      available: true,
    };
  }
  return out;
}

function cacheKey(text, voice, speed) {
  const s = Math.min(1.5, Math.max(0.5, Number(speed) || 1));
  return createHash("sha256").update(`${text}|${voice}|${Math.round(s * 100) / 100}`).digest("hex");
}

async function synthesize(text, voiceId, speed) {
  const s = Math.min(1.5, Math.max(0.5, Number(speed) || 1));
  const key = cacheKey(text, voiceId, s);
  const cachePath = join(CACHE_DIR, `${key}.wav`);
  const sidecar = `${cachePath}.json`;
  if (existsSync(cachePath) && existsSync(sidecar)) {
    try {
      const meta = JSON.parse(readFileSync(sidecar, "utf-8"));
      const engine = voice.engine === "mms" && !pythonInfo.available ? "node" : "local";
      return { ...meta, engine, wav: readFileSync(cachePath), key };
    } catch {
      /* resynth */
    }
  }
  const voice = manifestById.get(voiceId) || customVoices.get(voiceId);
  if (!voice) throw new Error(`unknown voice ${voiceId}`);
  let result;
  if (voice.engine === "mms" && !pythonInfo.available) {
    // no python — the Node engine (onnxruntime) covers MMS voices
    if (!nodeReady()) throw new Error("node engine unavailable (npm install onnxruntime-node)");
    result = await synthNode(text, voiceId, s);
  } else {
    // python worker handles BOTH piper and MMS voices (worker.py registry) —
    // one process, shared LRU: avoids OOM on small instances (Render 512MB)
    const resp = await callPython({
      action: "synthesize",
      text,
      voice: voiceId,
      speed: s,
      ...(customVoices.has(voiceId) ? { path: customVoices.get(voiceId).path, engine: voice.engine } : {}),
    });
    if (!resp.ok) throw new Error(resp.error || "python synthesis failed");
    result = {
      wav: readFileSync(resp.path),
      duration: resp.duration,
      sampleRate: resp.sampleRate,
      speedMode: resp.speedMode || "server",
    };
  }
  try {
    writeFileSync(cachePath, result.wav);
    writeFileSync(sidecar, JSON.stringify({ duration: result.duration, sampleRate: result.sampleRate, speedMode: result.speedMode }));
  } catch {
    /* best effort */
  }
  // engine tag must survive cache hits too — derive from the serving path
  result.engine = voice.engine === "mms" && !pythonInfo.available ? "node" : "local";
  return { ...result, key };
}

// ---------------------------------------------------------------------------
// HTTP server (CORS * — the AYTU app talks to this directly from the browser)
// ---------------------------------------------------------------------------

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Aytu-Key");
  res.setHeader(
    "Access-Control-Expose-Headers",
    "X-Aytu-Key, X-Aytu-Duration, X-Aytu-Speed-Mode, X-Aytu-Voice, X-Aytu-Engine"
  );
}

function sendJson(res, status, obj) {
  cors(res);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 1e6) req.destroy();
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
  });
}

/** Public API docs (OpenAPI 3.0 spec + Swagger UI page). */
const OPENAPI_SPEC = {
  openapi: "3.0.3",
  info: {
    title: "AYTU Voice API (self-hosted)",
    version: "1.4.0",
    description:
      "One-command, Python-optional Kazakh/Russian/Uzbek TTS service you host yourself.\n\n" +
      "Same /api/synthesize protocol as the hosted AYTU Voice API — point the AYTU+ app " +
      "(Parent → Voice → Custom TTS API) at this URL and all local voices run on YOUR device.",
    license: { name: "MIT", url: "https://github.com/emixor/aytu/blob/main/LICENSE" },
  },
  servers: [{ url: "/" }],
  tags: [
    { name: "Core", description: "Health and voices" },
    { name: "Synthesis", description: "Text to speech" },
    { name: "Model manager", description: "Install / monitor voice models" },
  ],
  paths: {
    "/api/health": {
      get: { tags: ["Core"], summary: "Health check", responses: { "200": { description: "OK" } } },
    },
    "/api/voices": {
      get: { tags: ["Core"], summary: "List installed voices", responses: { "200": { description: "Voice map" } } },
    },
    "/api/synthesize": {
      post: {
        tags: ["Synthesis"],
        summary: "Synthesize speech (audio/wav)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["text", "voice"],
                properties: {
                  text: { type: "string", maxLength: 1000, example: "Сәлем! Менің атым Ануар." },
                  voice: { type: "string", example: "kk-issai" },
                  speed: { type: "number", minimum: 0.5, maximum: 1.5 },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Audio", content: { "audio/wav": { schema: { type: "string", format: "binary" } } } },
          "202": { description: "Voice downloading — poll /api/downloads and retry" },
        },
      },
    },
    "/api/models": { get: { tags: ["Model manager"], summary: "Manifest + install state", responses: { "200": { description: "Models" } } } },
    "/api/models/install": {
      post: {
        tags: ["Model manager"],
        summary: "Install voices ({id}/{ids}/{url,name,lang,engine})",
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
                  name: { type: "string" },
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
    "/api/downloads": { get: { tags: ["Model manager"], summary: "Download progress", responses: { "200": { description: "State" } } } },
    "/api/downloads/cancel": { post: { tags: ["Model manager"], summary: "Cancel a download", responses: { "200": { description: "Canceled" } } } },
    "/api/audio/{key}": { get: { tags: ["Synthesis"], summary: "Fetch cached WAV by cache key", responses: { "200": { description: "Audio" } } } },
  },
};

function docsPage() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AYTU Voice API (self-hosted) — Docs</title>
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
  <h1>AYTU <span class="hl">Voice API</span> · self-hosted</h1>
  <nav><a href="/">Home</a><a href="/api/health">Health</a><a href="/api/openapi.json">openapi.json</a></nav>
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

function landingPage() {
  const voices = allVoices();
  const ready = Object.values(voices).filter((v) => v.available).length;
  const total = Object.keys(voices).length;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AYTU+ TTS API</title>
<style>
:root{color-scheme:light}
body{font-family:system-ui,-apple-system,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6;color:#1c1917}
h1{font-size:1.6rem} .ok{color:#059669;font-weight:700} .warn{color:#d97706;font-weight:700}
.card{border:1px solid #e7e5e4;border-radius:12px;padding:16px 20px;margin:16px 0}
code{background:#f5f5f4;padding:2px 6px;border-radius:6px;font-size:.9em}
a{color:#7c2d12}
</style></head><body>
<h1>AYTU+ self-hosted TTS API</h1>
<div class="card">
<b>Status:</b> <span class="ok">running</span> ·
<b>Node engine:</b> ${nodeReady() ? '<span class="ok">ready</span>' : '<span class="warn">onnxruntime-web missing</span>'} ·
<b>Python (piper):</b> ${pythonInfo.available ? '<span class="ok">ready</span>' : '<span class="warn">optional</span>'} ·
<b>Voices ready:</b> ${ready}/${total}
</div>
<div class="card">
<b>Connect to the AYTU app:</b><br>
Open AYTU → Ата-анаға (Parent) → Voice → <b>Custom TTS API</b> → paste:<br>
<code>http://localhost:${PORT}</code> → Test → Save. Done.
</div>
<div class="card">
<b>Endpoints:</b><br>
<code>GET /api/health</code> · <code>GET /api/voices</code> · <code>GET /api/models</code><br>
<code>POST /api/synthesize {text, voice, speed}</code> · <code>GET /api/downloads</code><br>
Missing voices download automatically (sha256-verified) on first use.
</div>
${pythonInfo.available ? "" : `<div class="card">
<b>Want the high-quality piper voices</b> (kk-issai-high, ru)? Install Python deps:<br>
<code>pip install piper-tts onnxruntime numpy</code> and restart.
</div>`}
<p><a href="https://github.com/emixor/aytu#self-hosted-tts-api">Documentation ↗</a></p>
</body></html>`;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (req.method === "OPTIONS") {
    cors(res);
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
    cors(res);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(landingPage());
    return;
  }

  if (req.method === "GET" && (url.pathname === "/api/docs" || url.pathname === "/docs")) {
    cors(res);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(docsPage());
    return;
  }

  if (req.method === "GET" && (url.pathname === "/api/openapi.json" || url.pathname === "/api/openapi")) {
    sendJson(res, 200, OPENAPI_SPEC);
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/health") {
    const voices = allVoices();
    sendJson(res, 200, {
      ok: true,
      service: "aytu-tts-selfhost",
      port: PORT,
      node: { available: nodeReady() },
      python: { available: pythonInfo.available, note: pythonInfo.note },
      manifestVoices: MANIFEST.voices.length,
      installedVoices: Object.values(voices).filter((v) => v.available).length,
      customVoices: customVoices.size,
      activeDownload,
      queuedDownloads: downloadQueue.length,
      cacheCount: 0,
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/voices") {
    sendJson(res, 200, { ok: true, voices: allVoices() });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/models") {
    const voices = MANIFEST.voices.map((v) => ({
      id: v.id,
      engine: v.engine,
      lang: v.lang,
      name: v.name,
      gender: v.gender,
      tier: v.tier ?? "",
      license: v.license ?? "",
      recommended: Boolean(v.recommended),
      installed: filesPresent(v),
      sizeBytes: v.files.reduce((a, f) => a + f.size, 0),
    }));
    sendJson(res, 200, { ok: true, voices, custom: [...customVoices.values()] });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/downloads") {
    sendJson(res, 200, { ok: true, active: activeDownload, queue: downloadQueue, history: downloadHistory });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/downloads/cancel") {
    const body = await readBody(req);
    if (body.id && activeDownload && activeDownload.id === body.id) downloadCancel.add(body.id);
    for (let i = downloadQueue.length - 1; i >= 0; i--) {
      if (downloadQueue[i].id === body.id) {
        downloadQueue.splice(i, 1);
      }
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/models/install") {
    const body = await readBody(req);
    // custom voice from URL
    if (body.url && /^https?:\/\//.test(body.url)) {
      try {
        const name = String(body.name || `custom-${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9_-]/g, "-");
        const engine = body.engine === "piper" ? "piper" : "mms";
        const onnxPath = join(VOICES_DIR, "custom", `${name}.onnx`);
        mkdirSync(dirname(onnxPath), { recursive: true });
        let tokensPath = null;
        const r1 = await fetch(body.url, { redirect: "follow" });
        if (!r1.ok) throw new Error(`onnx HTTP ${r1.status}`);
        writeFileSync(onnxPath, Buffer.from(await r1.arrayBuffer()));
        if (engine === "mms") {
          const tokenCandidates = [
            body.tokens,
            `${body.url.replace(/\.onnx.*$/, "")}-tokens.txt`,
            `${body.url.replace(/[^/]*$/, "")}vocab.json`,
          ].filter(Boolean);
          for (const tu of tokenCandidates) {
            try {
              const rt = await fetch(tu, { redirect: "follow" });
              if (!rt.ok) continue;
              let bytes = Buffer.from(await rt.arrayBuffer());
              if (tu.endsWith("vocab.json")) {
                const map = JSON.parse(bytes.toString("utf-8"));
                const lines = Object.entries(map).sort((a, b) => a[1] - b[1]).map(([ch, id]) => `${ch} ${id}`);
                bytes = Buffer.from(`${lines.join("\n")}\n`, "utf-8");
              }
              tokensPath = join(VOICES_DIR, "custom", `${name}-tokens.txt`);
              writeFileSync(tokensPath, bytes);
              break;
            } catch {
              /* next */
            }
          }
          if (!tokensPath) throw new Error("tokens not found (provide -tokens.txt sibling or body.tokens url)");
        }
        const rec = {
          id: name,
          engine,
          lang: body.lang || "kk",
          name: body.name || name,
          gender: body.gender || "female",
          license: "custom (user-provided)",
          path: onnxPath,
          ...(tokensPath ? { tokens: tokensPath } : {}),
          installedAt: new Date().toISOString(),
        };
        customVoices.set(name, rec);
        persistCustom();
        sendJson(res, 200, { ok: true, voice: name });
      } catch (e) {
        sendJson(res, 400, { ok: false, error: String(e.message || e) });
      }
      return;
    }
    // manifest voice by id
    const id = body.id || (body.ids && body.ids[0]);
    const voice = manifestById.get(id);
    if (!voice) {
      sendJson(res, 400, { ok: false, error: "unknown voice id" });
      return;
    }
    if (filesPresent(voice)) {
      sendJson(res, 200, { ok: true, already: true });
      return;
    }
    const rec = runDownload(voice);
    sendJson(res, 202, { ok: true, downloading: true, downloadId: rec.id, voice: voice.id, percent: 0 });
    return;
  }

  if (req.method === "GET" && url.pathname.startsWith("/api/audio/")) {
    const key = url.pathname.slice("/api/audio/".length).replace(/[^a-f0-9]/g, "");
    const p = join(CACHE_DIR, `${key}.wav`);
    if (!existsSync(p)) {
      sendJson(res, 404, { ok: false, error: "not found" });
      return;
    }
    cors(res);
    res.writeHead(200, { "Content-Type": "audio/wav", "Content-Length": statSync(p).size });
    createReadStream(p).pipe(res);
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/synthesize") {
    const body = await readBody(req);
    const text = String(body.text || "").trim();
    const voiceId = String(body.voice || "kk-issai");
    if (!text) {
      sendJson(res, 400, { ok: false, error: "text is required" });
      return;
    }
    if (text.length > 400) {
      sendJson(res, 400, { ok: false, error: "text too long" });
      return;
    }
    const voice = manifestById.get(voiceId) || customVoices.get(voiceId);
    if (!voice) {
      sendJson(res, 400, { ok: false, error: `unknown voice ${voiceId}` });
      return;
    }
    // custom piper voice registration with the worker (dynamic)
    if (customVoices.has(voiceId) && voice.engine === "piper" && pyWorker) {
      const cv = customVoices.get(voiceId);
      await callPython({ action: "register", voice: voiceId, path: cv.path, engine: "piper", lang: cv.lang, name: cv.name }).catch(
        () => {}
      );
    }
    if (!filesPresent(voice)) {
      const rec = runDownload(voice);
      sendJson(res, 202, { ok: true, downloading: true, downloadId: rec.id, voice: voiceId, percent: 0 });
      return;
    }
    const engineReady = voice.engine === "mms" ? nodeReady() || pythonInfo.available : pythonInfo.available;
    if (!engineReady) {
      sendJson(res, 503, {
        ok: false,
        error:
          voice.engine === "mms"
            ? "no engine available — run: npm install onnxruntime-node (or pip install piper-tts onnxruntime numpy)"
            : "python engine unavailable — pip install piper-tts onnxruntime numpy",
      });
      return;
    }
    try {
      const r = await synthesize(text, voiceId, body.speed ?? 1);
      cors(res);
      res.writeHead(200, {
        "Content-Type": "audio/wav",
        "Content-Length": r.wav.length,
        "X-Aytu-Key": r.key,
        "X-Aytu-Duration": String(r.duration ?? ""),
        "X-Aytu-Speed-Mode": r.speedMode ?? "server",
        "X-Aytu-Voice": voiceId,
        "X-Aytu-Engine": r.engine === "node" ? "node" : "local",
      });
      res.end(r.wav);
    } catch (e) {
      sendJson(res, 500, { ok: false, error: String(e.message || e) });
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: "not found" });
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

const ort = await getOrt();
nodeReadyFlag = Boolean(ort);
await startPyWorker().catch(() => {});
server.listen(PORT, "0.0.0.0", () => {
  const voices = allVoices();
  const ready = Object.values(voices).filter((v) => v.available).length;
  const total = Object.keys(voices).length;
  console.log("──────────────────────────────────────────────────────");
  console.log("  AYTU+ self-hosted TTS API");
  console.log(`  →  http://localhost:${PORT}`);
  console.log(`  Node engine (no Python): ${nodeReadyFlag ? "READY (MMS kk/uz)" : "missing onnxruntime-web"}`);
  console.log(`  Python piper:            ${pythonInfo.available ? "READY (all voices)" : `optional — ${pythonInfo.note}`}`);
  console.log(`  Voices ready:            ${ready}/${total} (missing ones auto-download)`);
  console.log("──────────────────────────────────────────────────────");
  console.log(`  Connect the app: Parent → Voice → Custom TTS API → http://localhost:${PORT}`);
  console.log("──────────────────────────────────────────────────────");
});
