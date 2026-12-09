/**
 * AYTU+ selfhost server tests — the one-click user-hosted TTS API.
 *
 * Spawns selfhost/server.mjs on a test port (Node engine only — the python
 * piper path is exercised by the mini-service suites) and verifies:
 *   1. /api/health: ok, node available, service name
 *   2. /            landing page HTML with quickstart
 *   3. /api/voices  manifest voices with available flags
 *   4. POST /api/synthesize kk-mms -> WAV (RIFF 16kHz), X-Aytu-* protocol
 *      headers identical to the mini-service (drop-in compatible)
 *   5. CORS: Access-Control-Allow-Origin * on responses + OPTIONS preflight
 *   6. cache: second identical request reuses the cached wav (X-Aytu-Key same)
 *   7. validation: empty text -> 400, long text -> 400, unknown voice -> 400
 *   8. GET /api/models: manifest + installed flags
 *   9. app-side: /api/tts?engine=remote&remoteUrl=<selfhost> synthesizes via
 *      the selfhost server (remote engine integration, no python needed)
 *  10. 202 auto-download protocol: unknown-on-disk manifest voice (kk-raya)
 *      -> 202 {downloading, downloadId} + /api/downloads reports progress
 *      (kk-raya is a piper voice — without python it stays queued; cancel it)
 *      NOTE: skipped when the model dir already has the file (dev machine).
 *
 * Run: bun test tests/selfhost.test.ts
 */

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, cpSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

// random port per run — immune to leaked servers from earlier runs
const PORT = 3090 + Math.floor(Math.random() * 100);
const BASE = `http://localhost:${PORT}`;
const APP = "http://localhost:3000";
const SELFHOST_DIR = join(import.meta.dir, "..", "selfhost");

let proc: ChildProcess | null = null;

function waitHealthy(timeoutMs = 30000): Promise<void> {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const res = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(1500) });
        if (res.ok) return resolve();
      } catch {
        /* not up yet */
      }
      if (Date.now() - t0 > timeoutMs) return reject(new Error("selfhost did not start"));
      setTimeout(tick, 500);
    };
    tick();
  });
}

describe("selfhost TTS API", () => {
  beforeAll(async () => {
    // fresh voices dir with just the kk-mms model (copied from the project)
    const voicesDir = join(SELFHOST_DIR, "voices");
    rmSync(join(voicesDir, "custom"), { recursive: true, force: true });
    mkdirSync(join(voicesDir, "kk"), { recursive: true });
    const src = join(import.meta.dir, "..", "mini-services", "aytu-tts", "voices", "kk");
    for (const f of ["mms-kaz.onnx", "mms-kaz-tokens.txt"]) {
      if (existsSync(join(src, f)) && !existsSync(join(voicesDir, "kk", f))) {
        cpSync(join(src, f), join(voicesDir, "kk", f));
      }
    }
    proc = spawn("node", ["server.mjs"], {
      cwd: SELFHOST_DIR,
      env: { ...process.env, AYTU_PORT: String(PORT), AYTU_PYTHON: "", AYTU_NO_PYTHON: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitHealthy();
  }, 60000);

  afterAll(() => {
    proc?.kill("SIGKILL");
  });

  test("health + landing + voices", async () => {
    const h = await (await fetch(`${BASE}/api/health`)).json();
    expect(h.ok).toBe(true);
    expect(h.service).toBe("aytu-tts-selfhost");
    expect(h.node.available).toBe(true);

    const page = await fetch(`${BASE}/`);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("AYTU+ self-hosted TTS API");
    expect(html).toContain(`http://localhost:${PORT}`);

    const v = await (await fetch(`${BASE}/api/voices`)).json();
    expect(v.ok).toBe(true);
    expect(v.voices["kk-mms"]).toBeDefined();
    expect(v.voices["kk-mms"].available).toBe(true);
    expect(Object.keys(v.voices).length).toBeGreaterThanOrEqual(9);
  });

  test("synthesize kk-mms + protocol headers + CORS", async () => {
    const res = await fetch(`${BASE}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Сәлем! Бұл — менің дауысым.", voice: "kk-mms", speed: 1 }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(res.headers.get("X-Aytu-Engine")).toBe("node");
    expect(res.headers.get("X-Aytu-Speed-Mode")).toBe("client");
    expect(res.headers.get("X-Aytu-Key")).toBeTruthy();
    const buf = Buffer.from(await res.arrayBuffer());
    expect(buf.readUInt32BE(0)).toBe(0x52494646); // RIFF
    expect(buf.readUInt32LE(24)).toBe(16000);
    expect(buf.length).toBeGreaterThan(8000);

    const pre = await fetch(`${BASE}/api/synthesize`, { method: "OPTIONS" });
    expect([200, 204]).toContain(pre.status);
    expect(pre.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  test("disk cache: same X-Aytu-Key + fast second call", async () => {
    const body = JSON.stringify({ text: "Кэш сынағы.", voice: "kk-mms", speed: 1 });
    const r1 = await fetch(`${BASE}/api/synthesize`, { method: "POST", headers: { "Content-Type": "application/json" }, body });
    const key1 = r1.headers.get("X-Aytu-Key");
    const t0 = Date.now();
    const r2 = await fetch(`${BASE}/api/synthesize`, { method: "POST", headers: { "Content-Type": "application/json" }, body });
    const ms = Date.now() - t0;
    expect(r2.headers.get("X-Aytu-Key")).toBe(key1);
    expect(ms).toBeLessThan(3000); // warm session + disk cache
  });

  test("validation errors", async () => {
    const r1 = await fetch(`${BASE}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "", voice: "kk-mms" }),
    });
    expect(r1.status).toBe(400);
    const r2 = await fetch(`${BASE}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "x".repeat(401), voice: "kk-mms" }),
    });
    expect(r2.status).toBe(400);
    const r3 = await fetch(`${BASE}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "test", voice: "nope" }),
    });
    expect(r3.status).toBe(400);
  });

  test("/api/models manifest state", async () => {
    const d = await (await fetch(`${BASE}/api/models`)).json();
    expect(d.ok).toBe(true);
    const kkMms = d.voices.find((v: { id: string }) => v.id === "kk-mms");
    expect(kkMms?.installed).toBe(true);
    const issai = d.voices.find((v: { id: string }) => v.id === "kk-issai");
    expect(issai).toBeDefined();
  });

  test("app engine=remote routes through the selfhost server", async () => {
    const qs = new URLSearchParams({
      text: "Сәлем, әлем!",
      lang: "kk",
      engine: "remote",
      voice: "kk-mms",
      remoteUrl: BASE,
    });
    const res = await fetch(`${APP}/api/tts?${qs.toString()}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Aytu-Engine")).toBe("remote");
    const buf = Buffer.from(await res.arrayBuffer());
    expect(buf.readUInt32BE(0)).toBe(0x52494646);
  });

  test("202 auto-download protocol for a missing voice (kk-raya)", async () => {
    // kk-raya is a piper voice — with AYTU_PYTHON="" it can't synthesize, but
    // the protocol contract (202 + downloads listing) must hold.
    const rayaOnDisk = existsSync(join(SELFHOST_DIR, "voices", "kk", "kk_KZ-raya-x_low.onnx"));
    const res = await fetch(`${BASE}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Сәлем", voice: "kk-raya", speed: 1 }),
    });
    if (rayaOnDisk) {
      // already present on this machine — either served (python) or 503
      expect([200, 503, 202]).toContain(res.status);
    } else {
      expect(res.status).toBe(202);
      const d = await res.json();
      expect(d.downloading).toBe(true);
      expect(d.downloadId).toBeTruthy();
      const dl = await (await fetch(`${BASE}/api/downloads`)).json();
      expect(dl.ok).toBe(true);
      // cancel to keep the test fast
      await fetch(`${BASE}/api/downloads/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: d.downloadId }),
      });
    }
  });
});
