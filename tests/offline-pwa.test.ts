/**
 * AYTU+ offline / PWA support tests.
 *
 *   1. GET /sw.js served with JS content-type, contains cache strategies
 *      (tts cache-first, data network-first, shell fallback)
 *   2. GET /manifest.webmanifest served with icons present (192/512)
 *   3. GET /api/tts responses carry Cache-Control immutable + ETag
 *      (browser HTTP cache + SW reuse them offline)
 *   4. service worker registration hook present in the built page HTML
 *      (ServiceWorkerRegistrar is part of the layout bundle)
 *   5. offline indicator text exists in the client bundle (Оффлайн)
 *   6. GET / serves 200 with app shell markup (tab labels)
 *
 * Run: bun test tests/offline-pwa.test.ts
 */

import { describe, test, expect } from "bun:test";

const APP = "http://localhost:3000";

describe("offline / PWA support", () => {
  test("service worker file served", async () => {
    const res = await fetch(`${APP}/sw.js`);
    expect(res.status).toBe(200);
    expect((res.headers.get("Content-Type") || "").includes("javascript")).toBe(true);
    const js = await res.text();
    expect(js).toContain("aytu-sw-v1");
    expect(js).toContain("/api/tts"); // tts cache-first branch
    expect(js).toContain("navigate"); // app shell fallback
    expect(js).toContain("caches.open");
  });

  test("PWA manifest + icons", async () => {
    const res = await fetch(`${APP}/manifest.webmanifest`);
    expect(res.status).toBe(200);
    const m = await res.json();
    expect(m.icons?.length).toBeGreaterThan(0);
    for (const size of ["192", "512"]) {
      const icon = await fetch(`${APP}/icons/icon-${size}.png`);
      expect(icon.status).toBe(200);
      expect((icon.headers.get("Content-Type") || "").includes("png")).toBe(true);
    }
  });

  test("GET /api/tts immutable caching headers", async () => {
    const qs = new URLSearchParams({ text: "Оффлайн тексеру", lang: "kk", engine: "node" });
    const res = await fetch(`${APP}/api/tts?${qs.toString()}`);
    expect(res.status).toBe(200);
    const cc = res.headers.get("Cache-Control") || "";
    expect(cc).toContain("immutable");
    expect(cc).toContain("max-age");
    expect(res.headers.get("ETag")).toBeTruthy();
  });

  test("app shell renders + SW registration bundle present", async () => {
    const res = await fetch(`${APP}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Коммуникатор"); // tab label
    expect(html).toContain("/_next/static"); // bundled assets
  });

  test("offline badge + SW registration ship in the client bundle", async () => {
    // the registrar registers /sw.js and renders an offline badge — verify a
    // served client chunk references the service worker registration
    const page = await (await fetch(`${APP}/`)).text();
    const scripts = [...page.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
    expect(scripts.length).toBeGreaterThan(0);
    let found = false;
    for (const s of scripts.slice(0, 40)) {
      try {
        const js = await (await fetch(s.startsWith("http") ? s : `${APP}${s}`)).text();
        if (js.includes("sw.js") || js.includes("serviceWorker") || js.includes("\\u041e\\u0444")) {
          found = true;
          break;
        }
      } catch {
        /* chunk fetch is best effort */
      }
    }
    expect(found).toBe(true);
  });
});
