/**
 * AYTU+ TTS Service
 * Bun HTTP server on port 3031 wrapping a persistent Python TTS worker
 * (Piper: Kazakh + Russian; MMS ONNX: Uzbek) with disk caching.
 *
 * Routes:
 *   GET  /api/health          -> { ok, worker, piper, onnxruntime, cacheCount }
 *   GET  /api/voices          -> { ok, voices: { key: {...meta} } }
 *   POST /api/synthesize      -> audio/wav  { text, voice, speed }
 *   GET  /api/audio/:key      -> cached wav by key
 */

import { spawn, type Subprocess } from "bun";
import { mkdirSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = 3031;
const CACHE_DIR = join(__dirname, "cache");
const VOICES_DIR = join(__dirname, "voices");
mkdirSync(CACHE_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Python worker management
// ---------------------------------------------------------------------------

// In Bun, spawn() stdin "pipe" returns a FileSink (write + flush directly)
// and stdout is a ReadableStream.
let worker: Subprocess<"pipe", "pipe", "inherit"> | null = null;
const pending = new Map<string, (resp: any) => void>();
let reqSeq = 0;

function startWorker(): void {
  const pythonBin = process.env.AYTU_PYTHON || "python3";
  worker = spawn({
    cmd: [pythonBin, join(__dirname, "worker.py")],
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

// ---------------------------------------------------------------------------
// HTTP server
// ---------------------------------------------------------------------------

const server = Bun.serve({
  port: PORT,
  async fetch(req): Promise<Response> {
    const url = new URL(req.url);
    const route = `${req.method} ${url.pathname}`;

    // CORS for the Next.js app (same origin via gateway, but be permissive)
    if (req.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders() });
    }

    try {
      if (route === "GET /api/health") {
        const pong = await askWorker({ action: "ping" }, 10_000);
        return jsonReply({ ok: true, service: "aytu-tts", port: PORT, ...pong, cacheCount: countCache() });
      }

      if (route === "GET /api/voices") {
        const resp = await askWorker({ action: "voices" }, 10_000);
        return jsonReply(resp);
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

        const resp = await askWorker({ action: "synthesize", text, voice, speed });
        if (!resp.ok) return jsonReply(resp, 500);
        return new Response(Bun.file(resp.path), {
          headers: {
            "Content-Type": "audio/wav",
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Aytu-Key": resp.key,
            "X-Aytu-Duration": String(resp.duration ?? 0),
            "X-Aytu-Sample-Rate": String(resp.sampleRate ?? 0),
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
console.log(`[aytu-tts] voices dir: ${VOICES_DIR}`);

// warm up worker + pre-check voices at boot
askWorker({ action: "ping" }, 30_000).then((r) => {
  console.log("[aytu-tts] boot ping:", JSON.stringify(r));
});

export default server;
