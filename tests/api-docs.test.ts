/**
 * AYTU+ public API docs tests (session 6).
 *
 * Verifies:
 *   1. GET /api/openapi — valid OpenAPI 3.0.3, 24 paths, required app paths
 *      present (tts, voices install, symbols, phrases, schedule, docs refs)
 *   2. GET /api/docs — 200, text/html, references /api/openapi + swagger-ui
 *   3. GET /api — info payload now advertises docs + openapi + example
 *   4. mini-service GET /api/openapi.json — valid spec, synthesize + models
 *      endpoints described
 *   5. mini-service GET /api/docs — 200 HTML swagger
 *   6. selfhost (spawned on a random port) serves /api/docs + /api/openapi.json
 *   7. every path in the app spec responds to its documented method
 *      (existence check via real HTTP call; body validity covered by other
 *      suites — here we only assert non-404 for GETs with safe params)
 *   8. known-voices list: 9 entries, all langs covered, URLs are https and
 *      .onnx, ids match the manifest ids
 *
 * Prereqs: app on :3000, aytu-tts mini-service on :3031, node available.
 * Run: bun test tests/api-docs.test.ts
 */

import { describe, test, expect, beforeAll, afterAll } from "bun:test";

const APP = "http://localhost:3000";
const TTS = "http://localhost:3031";

let spec: any;
let ttsSpec: any;

beforeAll(async () => {
  const r = await fetch(`${APP}/api/openapi`);
  spec = await r.json();
  const r2 = await fetch(`${TTS}/api/openapi.json`);
  ttsSpec = await r2.json();
});

describe("API docs — app", () => {
  test("openapi spec is valid 3.0.3 with 24 paths", () => {
    expect(spec.openapi).toBe("3.0.3");
    expect(spec.info.title).toBe("AYTU+ API");
    expect(Object.keys(spec.paths).length).toBe(24);
  });

  test("spec covers the key endpoints", () => {
    for (const p of [
      "/api/tts",
      "/api/voices",
      "/api/voices/install",
      "/api/voices/uninstall",
      "/api/voices/downloads",
      "/api/voices/downloads/cancel",
      "/api/voices/downloads/retry",
      "/api/voices/remote-check",
      "/api/symbols",
      "/api/phrases",
      "/api/favorites",
      "/api/profile",
      "/api/usage",
      "/api/usage/stats",
      "/api/schedule",
      "/api/passport",
      "/api/recordings",
      "/api/eguide",
      "/api/health",
    ]) {
      expect(spec.paths[p]).toBeDefined();
    }
  });

  test("tts POST documents engine enum + audio response", () => {
    const body = spec.paths["/api/tts"].post.requestBody.content["application/json"].schema.properties;
    expect(body.engine.enum).toContain("auto");
    expect(body.engine.enum).toContain("node");
    expect(spec.paths["/api/tts"].post.responses["200"].content["audio/wav"]).toBeDefined();
  });

  test("GET /api/docs serves Swagger UI HTML", async () => {
    const r = await fetch(`${APP}/api/docs`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type") || "").toContain("text/html");
    const html = await r.text();
    expect(html).toContain("/api/openapi");
    expect(html).toContain("swagger-ui");
  });

  test("GET /api advertises the docs", async () => {
    const r = await fetch(`${APP}/api`);
    const d = await r.json();
    expect(d.ok).toBe(true);
    expect(d.docs).toBe("/api/docs");
    expect(d.openapi).toBe("/api/openapi");
    expect(d.tts.example.url).toBe("/api/tts");
  });

  test("documented GET paths respond (not 404)", async () => {
    const safeGets: Record<string, string> = {
      "/api/health": "",
      "/api/symbols": "",
      "/api/phrases": "",
      "/api/favorites": "",
      "/api/profile": "",
      "/api/usage/stats": "",
      "/api/schedule": "",
      "/api/passport": "",
      "/api/recordings": "",
      "/api/eguide": "",
      "/api/voices": "",
      "/api/voices/downloads": "",
    };
    for (const [p] of Object.entries(safeGets)) {
      const r = await fetch(APP + p);
      expect(r.status).not.toBe(404);
    }
  });
});

describe("API docs — TTS mini-service", () => {
  test("openapi.json valid with synthesize + model manager", () => {
    expect(ttsSpec.openapi).toBe("3.0.3");
    expect(ttsSpec.info.title).toBe("AYTU Voice API");
    for (const p of [
      "/api/health",
      "/api/voices",
      "/api/synthesize",
      "/api/models",
      "/api/models/install",
      "/api/models/uninstall",
      "/api/downloads",
      "/api/downloads/cancel",
      "/api/downloads/retry",
    ]) {
      expect(ttsSpec.paths[p]).toBeDefined();
    }
    expect(ttsSpec.paths["/api/synthesize"].post.responses["202"]).toBeDefined();
  });

  test("GET /api/docs serves Swagger UI HTML", async () => {
    const r = await fetch(`${TTS}/api/docs`);
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain("/api/openapi.json");
    expect(html).toContain("swagger-ui");
  });
});

describe("API docs — selfhost", () => {
  let base = "";
  let proc: Bun.Subprocess | null = null;

  beforeAll(async () => {
    const port = 3300 + Math.floor(Math.random() * 300);
    base = `http://localhost:${port}`;
    proc = Bun.spawn(["node", "server.mjs"], {
      cwd: "selfhost",
      env: { ...process.env, PORT: String(port) },
      stdout: "ignore",
      stderr: "ignore",
    });
    // wait for boot
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(1000) });
        if (r.ok) break;
      } catch {
        /* booting */
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  });

  afterAll(() => {
    try {
      proc?.kill(9);
    } catch {
      /* already dead */
    }
  });

  test("/api/docs + /api/openapi.json respond", async () => {
    const d = await fetch(`${base}/api/docs`);
    expect(d.status).toBe(200);
    expect((await d.text()).length).toBeGreaterThan(500);
    const o = await fetch(`${base}/api/openapi.json`);
    expect(o.status).toBe(200);
    const spec = await o.json();
    expect(spec.paths["/api/synthesize"]).toBeDefined();
  });
});

describe("Known voice models list (dropdown hints)", () => {
  test("9 known voices cover kk/ru/uz with https .onnx URLs", async () => {
    const mod = await import("../src/lib/known-voices");
    const list = mod.KNOWN_VOICES;
    expect(list.length).toBe(9);
    const langs = new Set(list.map((v) => v.lang));
    expect(langs.has("kk")).toBe(true);
    expect(langs.has("ru")).toBe(true);
    expect(langs.has("uz")).toBe(true);
    for (const v of list) {
      expect(v.url.startsWith("https://")).toBe(true);
      expect(v.url.endsWith(".onnx")).toBe(true);
      expect(["piper", "mms"]).toContain(v.engine);
    }
  });

  test("known ids match the voice manifest ids", async () => {
    const manifest = Bun.file("mini-services/aytu-tts/voices.json");
    const m = await manifest.json();
    const manifestIds = new Set(m.voices.map((v: any) => v.id));
    const mod = await import("../src/lib/known-voices");
    for (const v of mod.KNOWN_VOICES) {
      expect(manifestIds.has(v.id)).toBe(true);
    }
  });
});
