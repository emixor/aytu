/**
 * AYTU+ tests for the session-9 feature set:
 *   /api/usage/stats        — wordsTotal (word-taps-only milestone counter)
 *   /api/usage POST         — replay|sos event types accepted
 *   /api/profile PUT        — extended a11y prefs round-trip
 *   /api/passport           — portfolio medical/family fields + topWords
 *   /api/passport?code=     — public emergency view by share code (+404)
 *
 * Prereqs: app on :3000. Run: bun test tests/session9-features.test.ts
 */

import { describe, test, expect, beforeAll } from "bun:test";

const APP = "http://localhost:3000";

beforeAll(async () => {
  const res = await fetch(`${APP}/api/health`);
  if (!res.ok) throw new Error("app not reachable");
});

// ---------------------------------------------------------------------------
// /api/usage/stats — wordsTotal counts word taps only
// ---------------------------------------------------------------------------

describe("usage stats wordsTotal", () => {
  test("stats include wordsTotal <= total", async () => {
    const r = await fetch(`${APP}/api/usage/stats`);
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.ok).toBe(true);
    expect(typeof d.stats.wordsTotal).toBe("number");
    expect(typeof d.stats.total).toBe("number");
    expect(d.stats.wordsTotal).toBeLessThanOrEqual(d.stats.total);
  });

  test("word tap increments wordsTotal by exactly 1", async () => {
    const before = (await (await fetch(`${APP}/api/usage/stats`)).json()).stats.wordsTotal as number;
    await fetch(`${APP}/api/usage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "word", symbolId: "test-session9", text: "тест", lang: "kk" }),
    });
    const after = (await (await fetch(`${APP}/api/usage/stats`)).json()).stats.wordsTotal as number;
    expect(after - before).toBe(1);
  });

  test("non-word events do NOT inflate wordsTotal", async () => {
    const before = (await (await fetch(`${APP}/api/usage/stats`)).json()).stats.wordsTotal as number;
    for (const type of ["phrase", "keyboard", "quick_phrase", "replay", "sos"]) {
      const r = await fetch(`${APP}/api/usage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, text: "тест", lang: "kk" }),
      });
      expect(r.status).toBe(201);
    }
    const after = (await (await fetch(`${APP}/api/usage/stats`)).json()).stats.wordsTotal as number;
    expect(after - before).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// /api/profile — extended a11y preferences round-trip
// ---------------------------------------------------------------------------

describe("profile extended a11y", () => {
  test("PUT/GET round-trip of all new a11y fields", async () => {
    const payload = {
      simpleMode: true,
      screenReader: true,
      altText: false,
      textScale: 1.3,
      uiZoom: 1.1,
      colorBlind: "deuteranopia",
    };
    const put = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    expect(put.status).toBe(200);
    const d = await put.json();
    expect(d.ok).toBe(true);
    expect(d.profile.simpleMode).toBe(true);
    expect(d.profile.screenReader).toBe(true);
    expect(d.profile.altText).toBe(false);
    expect(d.profile.textScale).toBe(1.3);
    expect(d.profile.uiZoom).toBe(1.1);
    expect(d.profile.colorBlind).toBe("deuteranopia");

    const get = await (await fetch(`${APP}/api/profile`)).json();
    expect(get.profile.colorBlind).toBe("deuteranopia");
    expect(get.profile.textScale).toBe(1.3);
  });

  test("out-of-range scales are rejected", async () => {
    const r = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ textScale: 3, uiZoom: 5 }),
    });
    expect(r.status).toBe(400);
  });

  test("invalid colorblind mode is rejected", async () => {
    const r = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ colorBlind: "nope" }),
    });
    expect(r.status).toBe(400);
  });

  // restore defaults so the demo profile isn't stuck in test mode
  test("reset a11y to defaults", async () => {
    const r = await fetch(`${APP}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        simpleMode: false,
        screenReader: false,
        altText: true,
        textScale: 1,
        uiZoom: 1,
        colorBlind: "none",
      }),
    });
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.profile.simpleMode).toBe(false);
    expect(d.profile.colorBlind).toBe("none");
  });
});

// ---------------------------------------------------------------------------
// /api/passport — portfolio + emergency
// ---------------------------------------------------------------------------

describe("passport portfolio", () => {
  test("GET returns portfolio fields + shareCode + topWords", async () => {
    const r = await fetch(`${APP}/api/passport`);
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.ok).toBe(true);
    const p = d.passport;
    for (const k of [
      "childName",
      "birthDate",
      "bloodType",
      "allergies",
      "medications",
      "medicalNotes",
      "doctorName",
      "doctorPhone",
      "homeAddress",
      "schoolName",
      "parentName",
      "parentPhone",
      "insuranceNumber",
      "shareCode",
      "topWords",
      "stats",
    ]) {
      expect(k in p).toBe(true);
    }
    expect(typeof p.shareCode).toBe("string");
    expect(Array.isArray(p.topWords)).toBe(true);
    expect(typeof p.stats.words).toBe("number");
  });

  test("PUT saves medical + family fields, GET reflects them", async () => {
    const put = await fetch(`${APP}/api/passport`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        allergies: "Тест аллергия",
        bloodType: "I Rh−",
        parentName: "Тест Ата-ана",
        schoolName: "Тест Мектеп",
      }),
    });
    expect(put.status).toBe(200);
    expect((await put.json()).ok).toBe(true);
    const get = await (await fetch(`${APP}/api/passport`)).json();
    expect(get.passport.allergies).toBe("Тест аллергия");
    expect(get.passport.bloodType).toBe("I Rh−");
    expect(get.passport.parentName).toBe("Тест Ата-ана");
    expect(get.passport.schoolName).toBe("Тест Мектеп");
  });

  test("public emergency view by share code", async () => {
    const p = (await (await fetch(`${APP}/api/passport`)).json()).passport;
    const r = await fetch(`${APP}/api/passport?code=${p.shareCode}&lang=ru`);
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.ok).toBe(true);
    expect(d.emergency.childName).toBe(p.childName);
    expect(d.emergency.allergies).toBe("Тест аллергия");
    // emergency subset carries only helper-relevant fields
    expect("shareCode" in d.emergency).toBe(false);
  });

  test("unknown share code → 404", async () => {
    const r = await fetch(`${APP}/api/passport?code=ZZZZZZ`);
    expect(r.status).toBe(404);
  });

  test("overlong medical field rejected", async () => {
    const r = await fetch(`${APP}/api/passport`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allergies: "x".repeat(500) }),
    });
    expect(r.status).toBe(400);
  });
});
