/**
 * AYTU+ download throttle settings — single source of truth for every
 * automatic download (voice models + portable CPython).
 *
 * Why: uncontrolled auto-downloads (a missing 128 MB voice model fetched at
 * full line speed) can saturate the sandbox uplink and take the whole site
 * down. Defaults are deliberately subtle: ONE download lane at ~2 MB/s.
 *
 * Changeable at runtime:
 *   service:  GET/POST /api/downloads/settings  {maxConcurrent, rateLimitKBps, autoDownload, reset}
 *   app:      GET/POST /api/voices/downloads/config
 *   boot env: AYTU_DL_CONCURRENCY (1..4), AYTU_DL_RATE_KBPS (0 = unlimited, else 128..16384),
 *             AYTU_DL_AUTODOWNLOAD (1/0)
 * Persistence: chosen values are written to .dl-settings.json next to this
 * file (committed — every platform restarts with the same profile) and
 * override the env defaults. POST {"reset":true} or delete the file to
 * re-seed from env/built-ins.
 */

import { existsSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SETTINGS_PATH = join(__dirname, ".dl-settings.json");

export interface DownloadSettings {
  /** parallel downloads — 1 = strictly sequential (default; "no multithreading unless configured") */
  maxConcurrent: number;
  /** per-stream cap in KB/s — 0 = unlimited */
  rateLimitKBps: number;
  /** auto-download missing voices on synthesize (false = manual installs only) */
  autoDownload: boolean;
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function envDefaults(): DownloadSettings {
  return {
    maxConcurrent: clampInt(process.env.AYTU_DL_CONCURRENCY, 1, 4, 1),
    rateLimitKBps: clampInt(process.env.AYTU_DL_RATE_KBPS, 0, 16384, 2048),
    autoDownload: process.env.AYTU_DL_AUTODOWNLOAD ? process.env.AYTU_DL_AUTODOWNLOAD !== "0" : true,
  };
}

function load(): DownloadSettings {
  const base = envDefaults();
  try {
    if (existsSync(SETTINGS_PATH)) {
      const saved = JSON.parse(readFileSync(SETTINGS_PATH, "utf-8")) as Partial<DownloadSettings>;
      return {
        maxConcurrent: clampInt(saved.maxConcurrent, 1, 4, base.maxConcurrent),
        rateLimitKBps: clampInt(saved.rateLimitKBps, 0, 16384, base.rateLimitKBps),
        autoDownload: typeof saved.autoDownload === "boolean" ? saved.autoDownload : base.autoDownload,
      };
    }
  } catch {
    /* corrupted settings file — fall back to env defaults */
  }
  return base;
}

export const dlSettings: DownloadSettings = load();

export function updateSettings(patch: Partial<DownloadSettings>): DownloadSettings {
  if (Number.isFinite(Number(patch?.maxConcurrent))) dlSettings.maxConcurrent = clampInt(patch.maxConcurrent, 1, 4, 1);
  if (Number.isFinite(Number(patch?.rateLimitKBps))) dlSettings.rateLimitKBps = clampInt(patch.rateLimitKBps, 0, 16384, 2048);
  if (typeof patch?.autoDownload === "boolean") dlSettings.autoDownload = patch.autoDownload;
  try {
    writeFileSync(SETTINGS_PATH, JSON.stringify(dlSettings, null, 2) + "\n");
  } catch {
    /* best-effort persist */
  }
  return { ...dlSettings };
}

export function resetSettings(): DownloadSettings {
  try {
    if (existsSync(SETTINGS_PATH)) unlinkSync(SETTINGS_PATH);
  } catch {
    /* best-effort */
  }
  const fresh = envDefaults();
  dlSettings.maxConcurrent = fresh.maxConcurrent;
  dlSettings.rateLimitKBps = fresh.rateLimitKBps;
  dlSettings.autoDownload = fresh.autoDownload;
  return { ...dlSettings };
}

/**
 * Pacing helper: given `bytes` received since `startedAtMs`, sleep just long
 * enough that the average rate stays at/under settings.rateLimitKBps.
 * Sleeps are chunked (<=250 ms) so cancel checks stay responsive, and the
 * limit is read live — a settings change applies to in-flight downloads.
 */
export async function pace(bytes: number, startedAtMs: number): Promise<void> {
  const kbps = dlSettings.rateLimitKBps;
  if (!kbps || kbps <= 0) return; // unlimited
  for (;;) {
    const allowed = (kbps * 1024 * (Date.now() - startedAtMs)) / 1000;
    const deficitMs = ((bytes - allowed) / (kbps * 1024)) * 1000;
    if (deficitMs <= 2) return;
    await new Promise((r) => setTimeout(r, Math.min(deficitMs, 250)));
  }
}
