/**
 * AYTU+ tests for the feature-expansion endpoints:
 *   /api/recordings (+ /audio) — Ана дауысы family voice
 *   /api/schedule (+ /[id])   — Кесте visual schedule
 *   /api/passport             — communication passport
 *   /api/eguide               — government navigator
 *   /api/profile (new a11y + passport fields)
 *
 * Prereqs: app on :3000. Run: bun test tests/api-features.test.ts
 */

import { describe, test, expect, beforeAll, afterAll } from "bun:test";

const APP = "http://localhost:3000";

// a tiny valid webm/opus payload (base64 of "AYTU-test-audio")
const TEST_AUDIO = "data:audio/webm;base64,QU5UVC1yZWNvcmRpbmc=";

let createdRecordingId = "";
let createdStepId = "";

beforeAll(async () => {
  const res = await fetch(`${APP}/api/health`);
  if (!res.ok) throw new Error("app not reachable");
});

// ---------------------------------------------------------------------------
// /api/recordings — family voice
// ---------------------------------------------------------------------------

describe("/api/recordings", () => {
  test("GET starts empty or lists metadata without audio blobs", async () => {
    const res = await fetch(`${APP}/api/recordings`);
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.ok).toBe(true);
    expect(Array.isArray(d.recordings)).toBe(true);
    for (const r of d.recordings) {
      expect(r.audio).toBeUndefined(); // audio must not ship in the list
      expect(r.label).toBeDefined();
    }
  });

  test("POST creates a recording", async () => {
    const res = await fetch(`${APP}/api/recordings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: "Тест: сәлем",
        text: "сәлем",
        lang: "kk",
        recordedBy: "Ана",
        durationMs: 900,
        audio: TEST_AUDIO,
      }),
    });
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.ok).toBe(true);
    expect(d.recording.id).toBeDefined();
    expect(d.recording.label).toBe("Тест: сәлем");
    createdRecordingId = d.recording.id;
  });

  test("POST with symbolId replaces the previous recording (one per symbol+person)", async () => {
    // find a real symbol
    const symRes = await fetch(`${APP}/api/symbols`);
    const sym = (await symRes.json()).symbols[0];
    const mk = (label: string) =>
      fetch(`${APP}/api/recordings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label,
          text: sym.speakKk,
          lang: "kk",
          recordedBy: "Әже",
          symbolId: sym.id,
          durationMs: 500,
          audio: TEST_AUDIO,
        }),
      }).then((r) => r.json());
    const a = await mk("Әже v1");
    const b = await mk("Әже v2");
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    const list = await fetch(`${APP}/api/recordings?symbolId=${sym.id}`).then((r) => r.json());
    const byGranny = list.recordings.filter((r: { recordedBy: string }) => r.recordedBy === "Әже");
    expect(byGranny.length).toBe(1);
    expect(byGranny[0].label).toBe("Әже v2");
    // cleanup
    await fetch(`${APP}/api/recordings?id=${byGranny[0].id}`, { method: "DELETE" });
  });

  test("POST rejects invalid payloads", async () => {
    const bad1 = await fetch(`${APP}/api/recordings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: "", text: "x", audio: TEST_AUDIO }),
    });
    expect(bad1.status).toBe(400);

    const bad2 = await fetch(`${APP}/api/recordings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: "ok", text: "ok", audio: "not-a-data-url" }),
    });
    expect(bad2.status).toBe(400);

    const bad3 = await fetch(`${APP}/api/recordings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: "ok", text: "ok", audio: `data:audio/webm;base64,${"A".repeat(700_000)}` }),
    });
    expect(bad3.status).toBe(400);
  });

  test("GET /api/recordings/audio streams the clip bytes", async () => {
    const res = await fetch(`${APP}/api/recordings/audio?id=${createdRecordingId}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("audio/");
    const buf = await res.arrayBuffer();
    expect(buf.byteLength).toBeGreaterThan(10);

    const missing = await fetch(`${APP}/api/recordings/audio?id=does-not-exist`);
    expect(missing.status).toBe(404);
  });

  test("DELETE removes a recording; 404 on unknown id", async () => {
    const res = await fetch(`${APP}/api/recordings?id=${createdRecordingId}`, { method: "DELETE" });
    expect(res.status).toBe(200);
    const gone = await fetch(`${APP}/api/recordings/audio?id=${createdRecordingId}`);
    expect(gone.status).toBe(404);

    const nf = await fetch(`${APP}/api/recordings?id=nope`, { method: "DELETE" });
    expect(nf.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// /api/schedule — visual schedule
// ---------------------------------------------------------------------------

describe("/api/schedule", () => {
  afterAll(async () => {
    await fetch(`${APP}/api/schedule?all=1`, { method: "DELETE" });
    // restore demo steps
    const seeds = [
      ["☀️ Ояну", "☀️ Проснуться", "☀️ Uygonish"],
      ["🥣 Таңертеңгі ас", "🥣 Завтрак", "🥣 Nonushta"],
      ["🎒 Мектеп", "🎒 Школа", "🎒 Maktab"],
    ];
    for (const [kk, ru, uz] of seeds) {
      await fetch(`${APP}/api/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titleKk: kk, titleRu: ru, titleUz: uz }),
      });
    }
  });

  test("POST creates a step with sortOrder", async () => {
    const res = await fetch(`${APP}/api/schedule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titleKk: "Тест қадам", titleRu: "Тест шагаг", titleUz: "Test qadam" }),
    });
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.ok).toBe(true);
    expect(d.step.done).toBe(false);
    expect(typeof d.step.sortOrder).toBe("number");
    createdStepId = d.step.id;
  });

  test("GET returns ordered steps", async () => {
    const res = await fetch(`${APP}/api/schedule`);
    const d = await res.json();
    expect(d.ok).toBe(true);
    expect(d.steps.length).toBeGreaterThanOrEqual(1);
    const orders = d.steps.map((s: { sortOrder: number }) => s.sortOrder);
    const sorted = [...orders].sort((a: number, b: number) => a - b);
    expect(orders).toEqual(sorted);
  });

  test("PATCH /[id] toggles done", async () => {
    const res = await fetch(`${APP}/api/schedule/${createdStepId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done: true }),
    });
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.step.done).toBe(true);
  });

  test("PATCH / resets all done flags", async () => {
    const res = await fetch(`${APP}/api/schedule`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resetDone: true }),
    });
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.steps.every((s: { done: boolean }) => !s.done)).toBe(true);
  });

  test("POST rejects empty titles and unknown symbols", async () => {
    const bad1 = await fetch(`${APP}/api/schedule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titleKk: "", titleRu: "x", titleUz: "x" }),
    });
    expect(bad1.status).toBe(400);

    const bad2 = await fetch(`${APP}/api/schedule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titleKk: "x", titleRu: "x", titleUz: "x", symbolId: "nope" }),
    });
    expect(bad2.status).toBe(404);
  });

  test("DELETE /[id] removes the step; 404 on unknown", async () => {
    const res = await fetch(`${APP}/api/schedule/${createdStepId}`, { method: "DELETE" });
    expect(res.status).toBe(200);
    const nf = await fetch(`${APP}/api/schedule/${createdStepId}`, { method: "DELETE" });
    expect(nf.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// /api/passport — communication passport
// ---------------------------------------------------------------------------

describe("/api/passport", () => {
  test("GET returns passport with stats + shareCode", async () => {
    const res = await fetch(`${APP}/api/passport`);
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.ok).toBe(true);
    expect(d.passport.childName.length).toBeGreaterThan(0);
    expect(d.passport.stats).toHaveProperty("words");
    expect(d.passport.stats).toHaveProperty("phrases");
    expect(d.passport.shareCode).toBeDefined();
  });

  test("PUT saves notes + emergency contact, GET reflects them", async () => {
    const put = await fetch(`${APP}/api/passport`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        noteKk: "Мен AYTU+ арқылы сөйлеймін",
        noteRu: "Я общаюсь через AYTU+",
        noteUz: "Men AYTU+ orqali gapiraman",
        emergencyContactName: "Айгүл (ана)",
        emergencyContactPhone: "+7 701 000 0000",
      }),
    });
    expect(put.status).toBe(200);
    expect((await put.json()).ok).toBe(true);

    const got = await fetch(`${APP}/api/passport`).then((r) => r.json());
    expect(got.passport.noteKk).toBe("Мен AYTU+ арқылы сөйлеймін");
    expect(got.passport.emergencyContactName).toBe("Айгүл (ана)");
    expect(got.passport.emergencyContactPhone).toBe("+7 701 000 0000");

    // clear again (no diagnosis is ever stored — notes only)
    await fetch(`${APP}/api/passport`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ noteKk: null, noteRu: null, noteUz: null, emergencyContactName: null, emergencyContactPhone: null }),
    });
  });

  test("PUT rejects invalid payloads", async () => {
    const bad = await fetch(`${APP}/api/passport`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ noteKk: 12345 }),
    });
    expect(bad.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// /api/eguide — government navigator
// ---------------------------------------------------------------------------

describe("/api/eguide", () => {
  test("returns services with trilingual content, docs and links", async () => {
    const res = await fetch(`${APP}/api/eguide`);
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.ok).toBe(true);
    expect(d.total).toBeGreaterThanOrEqual(5);
    expect(d.disclaimer.kk).toBeDefined();
    for (const s of d.services) {
      expect(s.titleKk.length).toBeGreaterThan(0);
      expect(s.titleRu.length).toBeGreaterThan(0);
      expect(s.titleUz.length).toBeGreaterThan(0);
      expect(s.descKk.length).toBeGreaterThan(10);
      expect(s.documents.length).toBeGreaterThan(0);
      expect(s.links.length).toBeGreaterThan(0);
      expect(s.links.every((l: { url: string }) => l.url.startsWith("http"))).toBe(true);
    }
    // must cover the key services from the case research
    const ids = d.services.map((s: { id: string }) => s.id);
    expect(ids).toContain("pmpk");
    expect(ids).toContain("ipra");
    expect(ids).toContain("allowance");
  });
});

// ---------------------------------------------------------------------------
// /api/profile — new a11y + passport fields
// ---------------------------------------------------------------------------

describe("/api/profile (a11y fields)", () => {
  test("PUT persists high contrast, reduced motion, grid density", async () => {
    const put = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ highContrast: true, reducedMotion: true, gridDensity: "4" }),
    });
    expect(put.status).toBe(200);
    const d = await put.json();
    expect(d.profile.highContrast).toBe(true);
    expect(d.profile.reducedMotion).toBe(true);
    expect(d.profile.gridDensity).toBe("4");

    // restore defaults
    const restore = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ highContrast: false, reducedMotion: false, gridDensity: "auto" }),
    });
    const rd = await restore.json();
    expect(rd.profile.highContrast).toBe(false);
    expect(rd.profile.gridDensity).toBe("auto");
  });

  test("PUT rejects invalid grid density", async () => {
    const bad = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gridDensity: "17" }),
    });
    expect(bad.status).toBe(400);
  });
});
