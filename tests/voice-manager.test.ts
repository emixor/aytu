/**
 * AYTU+ Voice Manager test suite.
 *
 * Covers the self-healing voice model infrastructure end-to-end:
 *   1.  Manifest integrity: every voice has files with sha256 + sources
 *   2.  On-disk sha256 spot-check matches the manifest (verify pipeline)
 *   3.  GitHub release mirror sources present + reachable (backup location #2)
 *   4.  /api/voices merged payload (models + downloads + deps)
 *   5.  New voice synthesis matrix: kk-iseke, ru-ruslan, kk-mms, uz-mms
 *       (piper server-side speed vs MMS client-side speed mode)
 *   6.  Auto-download E2E: uninstall → synth → 202 + background download
 *       → poll /api/downloads → done → synthesis succeeds
 *   7.  Cancel → retry E2E via a custom-URL install
 *   8.  Custom voice install + dynamic worker registration + uninstall
 *   9.  /api/tts speed-mode headers + ETag 304 regression
 *  10. Validation errors: bad URL, bad name, unknown id, double install
 *
 * Prereqs: app on :3000, aytu-tts on :3031 (initial voices downloaded).
 * Run: bun test tests/voice-manager.test.ts
 */

import { describe, test, expect, beforeAll } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const APP = "http://localhost:3000";
const TTS = "http://localhost:3031";
const VOICES_DIR = join(import.meta.dir, "..", "mini-services", "aytu-tts", "voices");

interface ModelVoice {
  id: string;
  engine: string;
  lang: string;
  name: string;
  sizeBytes?: number;
  recommended?: boolean;
  previewUrl?: string;
  files: { path: string; size: number; sha256: string; sources: { url: string; transform?: string }[] }[];
  state: { status: string; verified?: boolean; downloadId?: string; error?: string };
}

let models: ModelVoice[] = [];

async function j<T = any>(url: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const res = await fetch(url, init);
  const body = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, body };
}

async function poll(
  url: string,
  check: (b: any) => boolean,
  timeoutMs = 90_000,
  intervalMs = 700
): Promise<any> {
  const t0 = Date.now();
  for (;;) {
    const { body } = await j(url);
    if (check(body)) return body;
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll timeout: ${url}`);
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

function wavDuration(buf: ArrayBuffer): number {
  const dv = new DataView(buf);
  let off = 12;
  while (off + 8 <= buf.byteLength) {
    const id = String.fromCharCode(dv.getUint8(off), dv.getUint8(off + 1), dv.getUint8(off + 2), dv.getUint8(off + 3));
    const size = dv.getUint32(off + 4, true);
    if (id === "data") {
      const rate = 22050; // both known rates seen below; compute from fmt when needed
      return 0; // replaced below
    }
    off += 8 + size + (size % 2);
  }
  return 0;
}

/** duration from a synthesized WAV buffer */
function dur(buf: ArrayBuffer): number {
  if (buf.byteLength < 44) return 0;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== 0x52) return 0; // RIFF
  let off = 12;
  let rate = 0;
  let bits = 16;
  let ch = 1;
  while (off + 8 <= buf.byteLength) {
    const id = String.fromCharCode(dv.getUint8(off), dv.getUint8(off + 1), dv.getUint8(off + 2), dv.getUint8(off + 3));
    const size = dv.getUint32(off + 4, true);
    if (id === "fmt ") {
      ch = dv.getUint16(off + 10, true) || 1;
      rate = dv.getUint32(off + 12, true);
      bits = dv.getUint16(off + 22, true) || 16;
    } else if (id === "data") {
      const len = size === 0xffffffff ? buf.byteLength - (off + 8) : Math.min(size, buf.byteLength - (off + 8));
      return len / (rate * (bits / 8) * ch);
    }
    off += 8 + size + (size % 2);
  }
  return 0;
}

async function synth(voice: string, text: string, speed = 1.0): Promise<{ status: number; buf: ArrayBuffer; headers: Headers; json?: any }> {
  const res = await fetch(`${TTS}/api/synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice, speed }),
  });
  if (!res.ok && res.status !== 202) {
    return { status: res.status, buf: new ArrayBuffer(0), headers: res.headers, json: await res.json().catch(() => ({})) };
  }
  if (res.status === 202) {
    return { status: 202, buf: new ArrayBuffer(0), headers: res.headers, json: await res.json() };
  }
  return { status: 200, buf: await res.arrayBuffer(), headers: res.headers };
}

beforeAll(async () => {
  const { body } = await j(`${TTS}/api/models`);
  models = body.voices ?? [];
});

describe("voice manager: manifest integrity", () => {
  test("GET /api/models lists all 9 voices with valid states", () => {
    expect(models.length).toBe(9);
    for (const v of models) {
      expect(v.files.length).toBeGreaterThanOrEqual(2);
      expect(["installed", "missing", "queued", "downloading", "error"]).toContain(v.state.status);
      expect(v.state.verified).toBe(true);
    }
  });

  test("every file entry has sha256 + at least 2 sources (HF + GH mirror)", () => {
    for (const v of models) {
      for (const f of v.files) {
        expect(f.sha256).toMatch(/^[a-f0-9]{64}$/);
        expect(f.sources.length).toBeGreaterThanOrEqual(2);
        expect(f.sources[0].url).toContain("huggingface.co");
        expect(f.sources.some((s) => s.url.includes("github.com/emixor/aytu/releases/download/voices-v1"))).toBe(true);
      }
    }
  });

  test("on-disk sha256 matches manifest (spot-check: kk-issai config + uz tokens)", () => {
    const byId = new Map(models.map((m) => [m.id, m]));
    const jsonFile = byId.get("kk-issai")!.files.find((f) => f.path.endsWith(".onnx.json")!)!;
    const onDisk = readFileSync(join(VOICES_DIR, jsonFile.path));
    expect(createHash("sha256").update(onDisk).digest("hex")).toBe(jsonFile.sha256);

    const tokFile = byId.get("uz-mms")!.files.find((f) => f.path.endsWith("-tokens.txt")!)!;
    const tokDisk = readFileSync(join(VOICES_DIR, tokFile.path));
    expect(createHash("sha256").update(tokDisk).digest("hex")).toBe(tokFile.sha256);
    // tokens.txt format sanity: "char id" lines, has the | blank at id 0
    const first = tokDisk.toString("utf-8").split("\n")[0].split(" ");
    expect(first[0]).toBe("|");
    expect(Number(first[1])).toBe(0);
  });

  test("GitHub release mirror is reachable (HEAD 200 on a small asset)", async () => {
    const f = models.find((m) => m.id === "kk-raya")!.files.find((x) => x.path.endsWith(".onnx.json")!)!;
    const gh = f.sources.find((s) => s.url.includes("github.com"))!;
    const res = await fetch(gh.url, { method: "HEAD", redirect: "follow" });
    expect(res.ok).toBe(true);
    expect(Number(res.headers.get("content-length") || 0)).toBe(f.size);
  });
});

describe("voice manager: merged /api/voices payload", () => {
  test("includes models, downloads, deps + custom", async () => {
    const { status, body } = await j(`${APP}/api/voices`);
    expect(status).toBe(200);
    expect(Array.isArray(body.models)).toBe(true);
    expect(body.models.length).toBe(9);
    expect(body.downloads).toBeDefined();
    expect(Array.isArray(body.downloads.queue)).toBe(true);
    expect(body.deps.deps).toBe("ready");
    expect(Array.isArray(body.custom)).toBe(true);
  });
});

describe("voice manager: new voices synthesis matrix", () => {
  const SPEEDS = [0.5, 0.75, 1.0, 1.25, 1.5];

  test("kk-iseke (piper x_low): WAV + server-side speed scaling", async () => {
    const durs: number[] = [];
    for (const s of SPEEDS) {
      const r = await synth("kk-iseke", "Сәлем! Мен су ішкім келеді.", s);
      expect(r.status).toBe(200);
      expect(r.buf.byteLength).toBeGreaterThan(5000);
      expect(r.headers.get("X-Aytu-Speed-Mode")).toBe("server");
      durs.push(dur(r.buf));
    }
    expect(durs[0]).toBeGreaterThan(durs[2]); // 0.5x slower than 1x
    expect(durs[2]).toBeGreaterThan(durs[4]); // 1x slower than 1.5x
  });

  test("ru-ruslan (piper medium): WAV + server-side speed scaling", async () => {
    const durs: number[] = [];
    for (const s of SPEEDS) {
      const r = await synth("ru-ruslan", "Привет, меня зовут Айдос.", s);
      expect(r.status).toBe(200);
      expect(dur(r.buf)).toBeGreaterThan(0.3);
      durs.push(dur(r.buf));
    }
    expect(durs[0]).toBeGreaterThan(durs[2]);
    expect(durs[2]).toBeGreaterThan(durs[4]);
  });

  test("kk-mms (MMS kaz ONNX): WAV + client speed mode flag", async () => {
    const r = await synth("kk-mms", "Сәлем! Мен су ішкім келеді.", 1.0);
    expect(r.status).toBe(200);
    expect(r.buf.byteLength).toBeGreaterThan(5000);
    expect(r.headers.get("X-Aytu-Sample-Rate")).toBe("16000");
    expect(r.headers.get("X-Aytu-Speed-Mode")).toBe("client");
    // speed does NOT change duration server-side for this engine
    const r075 = await synth("kk-mms", "Сәлем! Мен су ішкім келеді.", 0.75);
    expect(Math.abs(dur(r075.buf) - dur(r.buf))).toBeLessThan(0.15);
  });

  test("uz-mms (MMS uzb ONNX): Latin input translit + WAV", async () => {
    const r = await synth("uz-mms", "Men suv ichkim keladi.", 1.0);
    expect(r.status).toBe(200);
    expect(r.buf.byteLength).toBeGreaterThan(3000);
    expect(r.headers.get("X-Aytu-Sample-Rate")).toBe("16000");
    expect(r.headers.get("X-Aytu-Speed-Mode")).toBe("client");
  });
});

describe("voice manager: auto-download on missing voice (LIVE self-healing)", () => {
  test(
    "uninstall kk-iseke → synth → 202 + auto background download → recovery → synth 200",
    async () => {
      // 1. uninstall
      const un = await j(`${TTS}/api/models/uninstall`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "kk-iseke" }),
      });
      expect(un.status).toBe(200);

      // 2. models now report missing
      const m = await j(`${TTS}/api/models`);
      const iseke = m.body.voices.find((v: ModelVoice) => v.id === "kk-iseke");
      expect(iseke.state.status).toBe("missing");

      // 3. synthesize → 202 + auto-download started
      const r = await synth("kk-iseke", "Сәлем!", 1.0);
      expect(r.status).toBe(202);
      expect(r.json.downloading).toBe(true);
      expect(r.json.downloadId).toBeTruthy();
      expect(r.json.voice).toBe("kk-iseke");

      // 4. poll downloads until done (28MB ≈ 3-10s from HF/GH)
      const done = await poll(`${TTS}/api/downloads`, (b) => {
        const rec = [b.active, ...(b.queue ?? []), ...(b.history ?? [])].find(
          (x: any) => x?.voiceId === "kk-iseke"
        );
        return rec?.status === "done" || rec?.status === "error";
      });
      const rec = [done.active, ...(done.queue ?? []), ...(done.history ?? [])].find(
        (x: any) => x?.voiceId === "kk-iseke"
      );
      expect(rec.status).toBe("done");
      expect(rec.bytesDone).toBe(rec.bytesTotal);
      expect(rec.percent).toBe(100);

      // 5. state verified again
      const m2 = await j(`${TTS}/api/models`);
      const iseke2 = m2.body.voices.find((v: ModelVoice) => v.id === "kk-iseke");
      expect(iseke2.state.status).toBe("installed");
      expect(iseke2.state.verified).toBe(true);

      // 6. synthesis works again
      const r2 = await synth("kk-iseke", "Сәлем!", 1.0);
      expect(r2.status).toBe(200);
      expect(r2.buf.byteLength).toBeGreaterThan(3000);
    },
    120_000
  );

  test("app-level /api/tts surfaces the auto-download (502 + downloading info)", async () => {
    // remove again, then call the APP endpoint (chain: local 202 → cartesia? kk → cloud fallback)
    await j(`${TTS}/api/models/uninstall`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "kk-iseke" }),
    });
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Сәлем", lang: "kk", voice: "kk-iseke", engine: "local" }),
    });
    // forced local engine: the mini-service answers 202 (auto-download started).
    // NEW (session 5): the in-process Node MMS engine now rescues this — the
    // child still hears Kazakh (engine=node) while the download progresses.
    // Contract: 200 via node (with X-Aytu-Downloading header) OR 502 with the
    // downloading payload (when the node engine is unavailable).
    if (res.status === 200) {
      expect(res.headers.get("X-Aytu-Downloading")).toBeTruthy();
    } else {
      expect(res.status).toBe(502);
      const body = await res.json();
      expect(body.downloading).toBeDefined();
      expect(body.downloading.voice).toBe("kk-iseke");
      expect(res.headers.get("X-Aytu-Downloading")).toBeTruthy();
    }
    // let the background download finish so later suites see it installed
    await poll(`${TTS}/api/downloads`, (b) => {
      const rec = [b.active, ...(b.queue ?? []), ...(b.history ?? [])].find((x: any) => x?.voiceId === "kk-iseke");
      return rec?.status === "done" || rec?.status === "error";
    }, 120_000);
    const r = await synth("kk-iseke", "Сәлем", 1.0);
    expect(r.status).toBe(200);
  }, 180_000);
});

describe("voice manager: cancel / retry (custom URL install)", () => {
  const CUSTOM_URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/iseke/x_low/kk_KZ-iseke-x_low.onnx";

  test(
    "install custom → cancel mid-download → retry → done → usable → uninstall",
    async () => {
      // 0. cleanup leftovers from a previous (failed) run, then install fresh
      await j(`${TTS}/api/models/uninstall`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "kk-custom-test" }),
      }).catch(() => {});
      // 1. start install
      const ins = await j(`${TTS}/api/models/install`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: CUSTOM_URL, name: "kk-custom-test", lang: "kk", engine: "piper" }),
      });
      expect([200, 202]).toContain(ins.status);

      // 2. wait until it appears (downloading/queued/verifying/done/error)
      await poll(`${TTS}/api/downloads`, (b) => {
        const rec = [b.active, ...(b.queue ?? [])].find((x: any) => x?.voiceId === "kk-custom-test");
        return !!rec && ["downloading", "verifying", "queued", "done", "error"].includes(rec.status);
      }, 30_000);
      const before = await j(`${TTS}/api/downloads`);
      const recBefore = [before.body.active, ...before.body.queue].find((x: any) => x?.voiceId === "kk-custom-test");

      // 3. cancel (skip if it already raced to done)
      if (recBefore?.status === "done") {
        // fast link finished before we could cancel — that's fine, verify + cleanup below
      } else if (recBefore) {
        const c = await j(`${TTS}/api/downloads/cancel`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: recBefore.id }),
        });
        expect(c.status).toBe(200);
        await poll(`${TTS}/api/downloads`, (b) => {
          const rec = [b.active, ...(b.queue ?? []), ...(b.history ?? [])].find((x: any) => x?.voiceId === "kk-custom-test");
          return rec?.status === "canceled" || rec?.status === "done";
        }, 30_000);
        const afterCancel = await j(`${TTS}/api/downloads`);
        const recAfter = [afterCancel.body.active, ...afterCancel.body.queue, ...afterCancel.body.history].find(
          (x: any) => x?.voiceId === "kk-custom-test"
        );
        expect(["canceled", "done"]).toContain(recAfter.status);

        // 4. retry (only if canceled; if it raced to done, skip)
        if (recAfter.status === "canceled") {
          const rt = await j(`${TTS}/api/downloads/retry`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: recAfter.id }),
          });
          expect(rt.status).toBe(200);
        }
      }

      // 5. wait for completion
      await poll(`${TTS}/api/downloads`, (b) => {
        const rec = [b.active, ...(b.queue ?? []), ...(b.history ?? [])].find((x: any) => x?.voiceId === "kk-custom-test");
        return rec?.status === "done" || rec?.status === "error";
      }, 120_000);
      const fin = await j(`${TTS}/api/downloads`);
      const recFin = [fin.body.active, ...fin.body.queue, ...fin.body.history].find(
        (x: any) => x?.voiceId === "kk-custom-test"
      );
      expect(recFin.status).toBe("done");

      // 6. custom voice appears in models + voices, and synthesizes (dynamic worker registration)
      const mv = await j(`${TTS}/api/models`);
      expect(mv.body.custom.some((c: any) => c.id === "kk-custom-test")).toBe(true);
      const vs = await j(`${TTS}/api/voices`);
      expect(vs.body.voices["kk-custom-test"].available).toBe(true);
      const r = await synth("kk-custom-test", "Сәлем әлем", 1.0);
      expect(r.status).toBe(200);
      expect(r.buf.byteLength).toBeGreaterThan(3000);

      // 7. cleanup
      const un = await j(`${TTS}/api/models/uninstall`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "kk-custom-test" }),
      });
      expect(un.status).toBe(200);
      const mv2 = await j(`${TTS}/api/models`);
      expect(mv2.body.custom.some((c: any) => c.id === "kk-custom-test")).toBe(false);
    },
    180_000
  );
});

describe("voice manager: validation + proxy routes", () => {
  test("install unknown id → 404", async () => {
    const { status } = await j(`${APP}/api/voices/install`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "no-such-voice" }),
    });
    expect(status).toBe(404);
  });

  test("custom install with bad URL → 400", async () => {
    const { status, body } = await j(`${APP}/api/voices/install`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "not-a-url", name: "x1", lang: "kk", engine: "piper" }),
    });
    expect(status).toBe(400);
    expect((body as any).ok).toBe(false);
  });

  test("custom install with non-onnx URL → 400", async () => {
    const { status } = await j(`${APP}/api/voices/install`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://example.com/voice.bin", name: "x2", lang: "kk", engine: "piper" }),
    });
    expect(status).toBe(400);
  });

  test("already-installed voice install → alreadyInstalled", async () => {
    const { status, body } = await j(`${APP}/api/voices/install`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "kk-issai" }),
    });
    expect(status).toBe(200);
    expect((body as any).alreadyInstalled).toBe(true);
  });

  test("downloads/cancel with unknown id → 404 via app proxy", async () => {
    const { status } = await j(`${APP}/api/voices/downloads/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "dl999" }),
    });
    expect(status).toBe(404);
  });

  test("downloads/retry with unknown id → 404 via app proxy", async () => {
    const { status } = await j(`${APP}/api/voices/downloads/retry`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "dl999" }),
    });
    expect(status).toBe(404);
  });

  test("GET /api/voices/downloads works via app proxy", async () => {
    const { status, body } = await j(`${APP}/api/voices/downloads`);
    expect(status).toBe(200);
    expect((body as any).ok).toBe(true);
    expect(Array.isArray((body as any).history)).toBe(true);
  });

  test("/api/tts speed-mode header forwarded through the app", async () => {
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Сәлем", lang: "kk", voice: "kk-mms", speed: 1 }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Aytu-Speed-Mode")).toBe("client");
    const res2 = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Сәлем", lang: "kk", voice: "kk-issai", speed: 1 }),
    });
    expect(res2.headers.get("X-Aytu-Speed-Mode")).toBe("server");
  });

  test("/api/tts ETag 304 regression", async () => {
    const res = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "ETag check", lang: "kk", voice: "kk-issai", speed: 1 }),
    });
    const etag = res.headers.get("ETag");
    expect(etag).toBeTruthy();
    const res2 = await fetch(`${APP}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "If-None-Match": etag! },
      body: JSON.stringify({ text: "ETag check", lang: "kk", voice: "kk-issai", speed: 1 }),
    });
    expect(res2.status).toBe(304);
  });
});
