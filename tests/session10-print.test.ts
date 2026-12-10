/**
 * AYTU+ tests for the session-10 print-scope fixes:
 *   print.ts               — 4 print scopes incl. new aytu-printing-qrview,
 *                            hash mirroring, no aggressive cleanup timer
 *   globals.css            — qrview print CSS (only .aytu-qr-print visible)
 *   EmergencySheet         — QR view prints ONLY child info (button + native
 *                            Ctrl+P beforeprint auto-scope), age from birthDate
 *   PassportCard           — age shown next to birthDate in portfolio print
 *   i18n                   — qrViewPrint in kk/ru/uz
 *   /api/passport?code=    — public emergency payload regression (all fields)
 *
 * Prereqs: app on :3000. Run: bun test tests/session10-print.test.ts
 */

import { describe, test, expect, beforeAll } from "bun:test";
import { readFileSync } from "node:fs";

const APP = "http://localhost:3000";
const read = (p: string) => readFileSync(`${import.meta.dir}/../${p}`, "utf8");

beforeAll(async () => {
  const res = await fetch(`${APP}/api/health`);
  if (!res.ok) throw new Error("app not reachable");
});

// ---------------------------------------------------------------------------
// print.ts — scope registry & hash mapping
// ---------------------------------------------------------------------------

describe("print scope registry (src/lib/print.ts)", () => {
  const src = read("src/lib/print.ts");

  test("exports all four print scopes", () => {
    for (const scope of [
      '"aytu-printing-ar"',
      '"aytu-printing-portfolio"',
      '"aytu-printing-emergency"',
      '"aytu-printing-qrview"',
    ]) {
      expect(src).toContain(scope);
    }
  });

  test("qrview scope mirrors into #print-qr hash", () => {
    expect(src).toContain('"aytu-printing-qrview": "#print-qr"');
  });

  test("NO aggressive early cleanup — the old 1.5s safety timer is gone", () => {
    // The old bug: cleanup fired 1.5s after window.print() while the Chrome
    // print preview was still open → the live preview re-rendered the whole
    // page. Cleanup must only run on real "left print" signals.
    expect(src).not.toContain("1500");
    expect(src).not.toMatch(/setTimeout\(cleanup,\s*1[\s_]?500\)/);
    expect(src).toContain('matchMedia("print")');
    expect(src).toContain("afterprint");
  });

  test("printScopeFromHash helper exists for page.tsx sync", () => {
    expect(src).toContain("export function printScopeFromHash");
  });

  test("clone-based printing: every scope has a target selector + prepare/cleanup", () => {
    for (const target of [
      '"aytu-printing-ar": ".print-area"',
      '"aytu-printing-portfolio": ".aytu-portfolio-print"',
      '"aytu-printing-emergency": ".aytu-emergency-print"',
      '"aytu-printing-qrview": ".aytu-qr-print"',
    ]) {
      expect(src).toContain(target);
    }
    expect(src).toContain("export function preparePrint");
    expect(src).toContain("export function cleanupPrint");
    expect(src).toContain('"aytu-print-clone"');
    // the clone must be created BEFORE window.print() so it is captured
    expect(src.indexOf("preparePrint(scope, orientation, margin)")).toBeLessThan(
      src.indexOf("window.print()")
    );
  });
});

// ---------------------------------------------------------------------------
// globals.css — qrview print CSS
// ---------------------------------------------------------------------------

describe("print CSS (src/app/globals.css)", () => {
  const css = read("src/app/globals.css");

  test("qrview scope hides everything except .aytu-qr-print", () => {
    expect(css).toContain("body.aytu-printing-qrview *");
    expect(css).toContain("body.aytu-printing-qrview .aytu-qr-print");
    expect(css).toMatch(/body\.aytu-printing-qrview \.aytu-qr-print\s*,\s*\n?\s*body\.aytu-printing-qrview \.aytu-qr-print \*/);
  });

  test("qrview scope flattens the fixed overlay + hides controls", () => {
    expect(css).toContain(".aytu-qr-print .aytu-qr-sticky");
    expect(css).toMatch(/aytu-printing-qrview \.no-print/);
  });

  test("all four scopes present in CSS", () => {
    for (const s of ["aytu-printing-ar", "aytu-printing-portfolio", "aytu-printing-emergency", "aytu-printing-qrview"]) {
      expect(css).toContain(s);
    }
  });

  test("clone-based printing: app root hidden, clone shown, static flow", () => {
    expect(css).toContain("#aytu-print-clone");
    expect(css).toMatch(/body\.aytu-printing-qrview \.aytu-app-root/);
    expect(css).toContain('body[class*="aytu-printing-"] #aytu-print-clone');
    // clones must not stay absolutely positioned (clean pagination)
    expect(css).toContain("#aytu-print-clone .aytu-qr-print");
    expect(css).toContain("position: static !important");
    // clone is invisible on screen
    expect(css).toMatch(/#aytu-print-clone\s*{\s*display: none;/);
  });
});

// ---------------------------------------------------------------------------
// EmergencySheet — QR view prints only child info
// ---------------------------------------------------------------------------

describe("EmergencySheet (QR scan view)", () => {
  const src = read("src/components/aytu/parent/EmergencySheet.tsx");

  test("sheet root carries the .aytu-qr-print scope class", () => {
    expect(src).toContain("aytu-qr-print fixed inset-0");
  });

  test("native print (Ctrl+P) prepares the FULL print state via beforeprint", () => {
    expect(src).toContain('addEventListener("beforeprint"');
    expect(src).toContain('preparePrint("aytu-printing-qrview", "portrait", "10mm")');
  });

  test("print button uses the qrview scope (header + bottom)", () => {
    const uses = src.match(/printPage\("portrait", "aytu-printing-qrview"/g) ?? [];
    expect(uses.length).toBeGreaterThanOrEqual(2);
  });

  test("age computed from birthDate", () => {
    expect(src).toContain("function ageFromBirth");
    expect(src).toContain("ageSuffix");
  });

  test("interactive controls marked no-print", () => {
    expect(src).toMatch(/no-print/);
  });
});

// ---------------------------------------------------------------------------
// PassportCard — portfolio print shows age
// ---------------------------------------------------------------------------

describe("PassportCard (portfolio print)", () => {
  const src = read("src/components/aytu/parent/PassportCard.tsx");

  test("age helper + display next to birthDate", () => {
    expect(src).toContain("function ageFromBirth");
    expect(src).toContain('t(lang, "birthDate")');
    expect(src).toMatch(/age !== null/);
  });

  test("portfolio + emergency print scopes unchanged", () => {
    expect(src).toContain('"aytu-printing-portfolio"');
    expect(src).toContain('"aytu-printing-emergency"');
  });
});

// ---------------------------------------------------------------------------
// page.tsx — hash sync covers the qrview scope
// ---------------------------------------------------------------------------

describe("page.tsx hash sync", () => {
  const src = read("src/app/page.tsx");

  test("uses printScopeFromHash + preparePrint/cleanupPrint (covers #print-qr)", () => {
    expect(src).toContain("printScopeFromHash");
    expect(src).toContain("preparePrint(scope)");
    expect(src).toContain("cleanupPrint()");
    expect(src).toContain("hashchange");
    expect(src).toContain("aytu-app-root");
  });
});

// ---------------------------------------------------------------------------
// i18n — qrViewPrint in all three languages
// ---------------------------------------------------------------------------

describe("i18n qrViewPrint", () => {
  const src = read("src/lib/i18n.ts");

  test("kk/ru/uz all define qrViewPrint", () => {
    const hits = src.match(/qrViewPrint:/g) ?? [];
    expect(hits.length).toBe(3);
    expect(src).toContain("Бала туралы ақпаратты басып шығару");
    expect(src).toContain("Печать информации о ребёнке");
  });
});

// ---------------------------------------------------------------------------
// API regression — public emergency view carries every child-info field
// ---------------------------------------------------------------------------

describe("/api/passport?code= emergency payload", () => {
  test("emergency payload includes identity, medical, family, contact fields", async () => {
    const pr = await fetch(`${APP}/api/passport`);
    const pd = await pr.json();
    expect(pd.ok).toBe(true);
    const code = pd.passport?.shareCode as string;
    expect(code).toBeTruthy();

    const r = await fetch(`${APP}/api/passport?code=${encodeURIComponent(code)}&lang=kk`);
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.ok).toBe(true);
    const e = d.emergency;
    // identity / about-me
    expect(e.childName).toBeTruthy();
    expect(typeof e.note).toBe("string");
    // medical & parental data
    for (const k of [
      "birthDate",
      "bloodType",
      "allergies",
      "medications",
      "medicalNotes",
      "doctorName",
      "doctorPhone",
      "insuranceNumber",
    ]) {
      expect(k in e).toBe(true);
    }
    // contacts & address
    for (const k of ["emergencyContactName", "emergencyContactPhone", "parentName", "parentPhone", "homeAddress"]) {
      expect(k in e).toBe(true);
    }
  });

  test("unknown code → notfound", async () => {
    const r = await fetch(`${APP}/api/passport?code=ZZZZZZ&lang=kk`);
    expect(r.status).toBe(404);
  });
});
