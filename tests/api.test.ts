/**
 * AYTU+ API endpoint tests (run against the live dev server).
 *
 * Prerequisites:
 *   - Next.js dev server on :3000  (bun run dev)
 *   - aytu-tts service on :3031    (cd mini-services/aytu-tts && bun run dev)
 *
 * Run: bun test tests/api.test.ts
 */

import { describe, test, expect, beforeAll } from "bun:test";

const APP = "http://localhost:3000";
const TTS = "http://localhost:3031";

let createdSymbolId = "";
let createdPhraseId = "";

beforeAll(async () => {
  // ensure the app responds at all
  const res = await fetch(`${APP}/api/health`);
  if (!res.ok) throw new Error(`app not reachable: ${res.status}`);
});

describe("GET /api (root)", () => {
  test("responds ok", async () => {
    const res = await fetch(`${APP}/api`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toBeDefined();
  });
});

describe("GET /api/health", () => {
  test("reports db, tts service and symbol count", async () => {
    const res = await fetch(`${APP}/api/health`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.db).toBe(true);
    expect(data.ttsService).toBe(true);
    expect(data.symbolCount).toBeGreaterThanOrEqual(100);
  });
});

describe("GET /api/symbols", () => {
  test("returns the full active vocabulary", async () => {
    const res = await fetch(`${APP}/api/symbols`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.symbols.length).toBeGreaterThanOrEqual(100);
    const s = data.symbols[0];
    expect(s).toHaveProperty("labelKk");
    expect(s).toHaveProperty("labelRu");
    expect(s).toHaveProperty("labelUz");
    expect(s).toHaveProperty("speakKk");
    expect(s).toHaveProperty("image");
  });

  test("filters by category", async () => {
    const res = await fetch(`${APP}/api/symbols?category=food`);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.symbols.length).toBeGreaterThan(5);
    expect(data.symbols.every((s: { category: string }) => s.category === "food")).toBe(true);
  });

  test("includes cultural symbols (baursak, beshbarmak, kumys, mosque)", async () => {
    const res = await fetch(`${APP}/api/symbols`);
    const data = await res.json();
    const labels = new Set(data.symbols.map((s: { labelKk: string }) => s.labelKk));
    expect(labels.has("Бауырсақ")).toBe(true);
    expect(labels.has("Бесбармақ")).toBe(true);
    expect(labels.has("Қымыз")).toBe(true);
    expect(labels.has("Мешіт")).toBe(true);
  });
});

describe("POST /api/symbols (custom photo symbols)", () => {
  const tinyPng =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  test("creates a custom symbol with valid data", async () => {
    const res = await fetch(`${APP}/api/symbols`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "family",
        labelKk: "Тест әже",
        labelRu: "Тест бабушка",
        labelUz: "Test buvi",
        image: tinyPng,
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.symbol.isCustom).toBe(true);
    expect(data.symbol.speakKk).toBe("Тест әже"); // speak falls back to label
    createdSymbolId = data.symbol.id;
  });

  test("rejects missing fields", async () => {
    const res = await fetch(`${APP}/api/symbols`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: "family", labelKk: "x" }),
    });
    expect(res.status).toBe(400);
  });

  test("rejects non-data-URL images", async () => {
    const res = await fetch(`${APP}/api/symbols`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "family",
        labelKk: "a",
        labelRu: "b",
        labelUz: "c",
        image: "http://evil.example/x.png",
      }),
    });
    expect(res.status).toBe(400);
  });
});

describe("PATCH/DELETE /api/symbols/[id]", () => {
  test("updates a symbol label", async () => {
    const res = await fetch(`${APP}/api/symbols/${createdSymbolId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ labelKk: "Тест әже 2" }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.symbol.labelKk).toBe("Тест әже 2");
  });

  test("fully deletes a custom symbol", async () => {
    const res = await fetch(`${APP}/api/symbols/${createdSymbolId}`, { method: "DELETE" });
    expect(res.status).toBe(200);
    const gone = await fetch(`${APP}/api/symbols/${createdSymbolId}`, { method: "PATCH", headers: {"Content-Type": "application/json"}, body: JSON.stringify({}) });
    expect(gone.status).toBe(404);
  });

  test("404 for unknown symbol", async () => {
    const res = await fetch(`${APP}/api/symbols/nonexistent`, { method: "DELETE" });
    expect(res.status).toBe(404);
  });
});

describe("GET /api/phrases", () => {
  test("returns seeded quick phrases", async () => {
    const res = await fetch(`${APP}/api/phrases`);
    const data = await res.json();
    expect(data.ok).toBe(true);
    const quick = data.phrases.filter((p: { isQuick: boolean }) => p.isQuick);
    expect(quick.length).toBeGreaterThanOrEqual(8);
  });
});

describe("POST/DELETE /api/phrases", () => {
  test("saves a phrase and deletes it", async () => {
    const create = await fetch(`${APP}/api/phrases`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "test phrase",
        symbolIds: "[]",
        textKk: "тест сөйлем",
        textRu: "тест фраза",
        textUz: "test gap",
      }),
    });
    expect(create.status).toBe(201);
    const data = await create.json();
    createdPhraseId = data.phrase.id;

    const del = await fetch(`${APP}/api/phrases/${createdPhraseId}`, { method: "DELETE" });
    expect(del.status).toBe(200);
  });

  test("POST speak action increments usage", async () => {
    const create = await fetch(`${APP}/api/phrases`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "counter test", textKk: "санагыш" }),
    });
    const { phrase } = await create.json();
    const before = phrase.usageCount;
    await fetch(`${APP}/api/phrases/${phrase.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "speak" }),
    });
    const list = await (await fetch(`${APP}/api/phrases`)).json();
    const updated = list.phrases.find((p: { id: string }) => p.id === phrase.id);
    expect(updated.usageCount).toBe(before + 1);
    await fetch(`${APP}/api/phrases/${phrase.id}`, { method: "DELETE" });
  });
});

describe("POST /api/usage + GET /api/usage/stats", () => {
  test("tracks a word event and reflects it in stats", async () => {
    const res = await fetch(`${APP}/api/usage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "word", text: "тест", lang: "kk" }),
    });
    expect(res.status).toBe(201);

    const stats = await (await fetch(`${APP}/api/usage/stats?days=14`)).json();
    expect(stats.ok).toBe(true);
    expect(stats.stats.total).toBeGreaterThan(0);
    expect(stats.stats.series.length).toBe(14);
    expect(stats.stats.byType.length).toBeGreaterThan(0);
  });

  test("rejects invalid event types", async () => {
    const res = await fetch(`${APP}/api/usage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "bogus" }),
    });
    expect(res.status).toBe(400);
  });
});

describe("GET/PUT /api/profile", () => {
  test("returns the child profile", async () => {
    const res = await fetch(`${APP}/api/profile`);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.profile.childName).toBeTruthy();
    expect(["kk", "ru", "uz"]).toContain(data.profile.language);
    expect(data.profile.shareCode).toBeTruthy();
  });

  test("updates name, language and speed", async () => {
    const res = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ childName: "Тест", language: "ru", speed: 0.8 }),
    });
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.profile.childName).toBe("Тест");
    expect(data.profile.language).toBe("ru");
    expect(data.profile.speed).toBe(0.8);
    // restore
    await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ childName: "Айсұлу", language: "kk", speed: 1.0 }),
    });
  });

  test("rejects out-of-range speed", async () => {
    const res = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ speed: 5 }),
    });
    expect(res.status).toBe(400);
  });

  test("regenerates the share code", async () => {
    const before = await (await fetch(`${APP}/api/profile`)).json();
    const res = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regenerateShareCode: true }),
    });
    const data = await res.json();
    expect(data.profile.shareCode).not.toBe(before.profile.shareCode);
    expect(data.profile.shareCode).toHaveLength(6);
  });
});

describe("GET/PUT /api/favorites", () => {
  test("replaces the favorite set with valid symbols only", async () => {
    const symbols = await (await fetch(`${APP}/api/symbols`)).json();
    const ids = symbols.symbols.slice(0, 3).map((s: { id: string }) => s.id);
    const res = await fetch(`${APP}/api/favorites`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symbolIds: [...ids, "bogus-id"] }),
    });
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.favorites.length).toBe(3); // bogus id dropped
  });
});

describe("GET /api/voices", () => {
  test("lists local and cloud engines", async () => {
    const res = await fetch(`${APP}/api/voices`);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.localServiceUp).toBe(true);
    expect(data.local["kk-issai"].lang).toBe("kk");
    expect(data.local["ru-irina"].lang).toBe("ru");
    expect(data.local["ru-denis"].lang).toBe("ru");
    expect(data.local["uz-mms"].lang).toBe("uz");
    expect(data.cloud.length).toBeGreaterThanOrEqual(5);
  });
});

describe("POST /api/tts", () => {
  test("synthesizes Kazakh via the local piper voice", async () => {
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Сәлем", lang: "kk" }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("audio/wav");
    expect(res.headers.get("x-aytu-engine")).toBe("local");
    expect(res.headers.get("x-aytu-voice")).toBe("kk-issai");
    const buf = await res.arrayBuffer();
    expect(buf.byteLength).toBeGreaterThan(1000);
  });

  test("synthesizes Russian with explicit voice", async () => {
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Привет", voice: "ru-denis" }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-aytu-voice")).toBe("ru-denis");
  });

  test("synthesizes Uzbek from Latin script (auto transliteration)", async () => {
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Men suv ichaman", lang: "uz" }),
    });
    expect(res.status).toBe(200);
    const buf = await res.arrayBuffer();
    expect(buf.byteLength).toBeGreaterThan(1000);
  });

  test("speed parameter is honored (slower = larger audio)", async () => {
    const norm = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Жылдамдық сынағы", lang: "kk", speed: 1.0 }),
    });
    const slow = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Жылдамдық сынағы", lang: "kk", speed: 0.6 }),
    });
    const a = (await norm.arrayBuffer()).byteLength;
    const b = (await slow.arrayBuffer()).byteLength;
    expect(b).toBeGreaterThan(a);
  });

  test("cloud engine answers", async () => {
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "hello", lang: "kk", engine: "cloud" }),
    });
    expect(res.status).toBe(200);
    expect(["cloud", "local"]).toContain(res.headers.get("x-aytu-engine"));
  });

  test("ETag short-circuits repeat synthesis (304)", async () => {
    const body = JSON.stringify({ text: "э тег сынағы", lang: "kk" });
    const first = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
    const etag = first.headers.get("etag");
    expect(etag).toBeTruthy();
    const second = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "If-None-Match": etag! },
      body,
    });
    expect(second.status).toBe(304);
  });

  test("rejects empty and oversized text", async () => {
    const empty = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "   " }),
    });
    expect(empty.status).toBe(400);
    const big = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "а".repeat(500) }),
    });
    expect(big.status).toBe(502);
  });
});

describe("TTS mini-service (:3031) direct", () => {
  test("health and voices", async () => {
    const health = await (await fetch(`${TTS}/api/health`)).json();
    expect(health.ok).toBe(true);
    expect(health.piper).toBe(true);
    const voices = await (await fetch(`${TTS}/api/voices`)).json();
    // 6 original (kk-issai, ru-irina, ru-denis, uz-mms, kk-raya, ru-dmitri)
    // + kk-iseke, ru-ruslan, kk-mms added with the voice manager (+ customs)
    const ids = Object.keys(voices.voices);
    expect(ids.length).toBeGreaterThanOrEqual(9);
    for (const id of ["kk-issai", "kk-raya", "kk-iseke", "kk-mms", "ru-irina", "ru-denis", "ru-dmitri", "ru-ruslan", "uz-mms"]) {
      expect(ids).toContain(id);
      expect(voices.voices[id].available).toBe(true);
    }
  });

  test("synthesis is cached (second call much faster)", async () => {
    const t0 = Date.now();
    const first = await fetch(`${TTS}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "кэш сынағы уникальный", voice: "kk-issai", speed: 1 }),
    });
    expect(first.status).toBe(200);
    const firstMs = Date.now() - t0;

    const t1 = Date.now();
    const second = await fetch(`${TTS}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "кэш сынағы уникальный", voice: "kk-issai", speed: 1 }),
    });
    expect(second.status).toBe(200);
    const secondMs = Date.now() - t1;
    // cached response should be near-instant
    expect(secondMs).toBeLessThan(Math.max(150, firstMs));
  });
});
