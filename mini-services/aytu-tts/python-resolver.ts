/**
 * AYTU+ Python runtime resolver — survives sandbox re-provisions.
 *
 * The Z.ai sandbox sometimes wipes .venv (and .env) outside the repo, and can
 * even remove every Python interpreter. Strategy (in order):
 *
 *  1. CANDIDATE VENVS (2+ paths): project .venv, .venv-fallback (a cloned
 *     backup), pyvenv, /home/z/.venv, AYTU_PYTHON env override.
 *     PLUS the AYTU project-root copies (additional fallback route, never
 *     removes the others): /home/z/my-project/.venv (root-level venv clone)
 *     and /home/z/my-project/runtime/python (root-level portable CPython).
 *  2. PATH SEARCH: python3.13 / 3.12 / 3.11 / 3.10 / python3 / python —
 *     if one can `import piper` use it directly.
 *  3. FILESYSTEM SEARCH: bounded `find` sweep of common install roots for
 *     any python3 executable (also catches interpreters the PATH misses).
 *  4. REPAIR: take the first working base interpreter, create/repair the
 *     project-local .venv and pip install piper-tts + onnxruntime + numpy.
 *     (Also tries --break-system-packages on the base as a last-ditch.)
 *  5. AUTO-DOWNLOAD: if NO Python exists at all, download a portable
 *     standalone CPython (astral-sh/python-build-standalone) into
 *     runtime/python, build the venv from it and install deps.
 *
 * After any successful resolve, a background job clones .venv →
 * .venv-fallback so the next wipe has a fast local restore path.
 */

import { existsSync, mkdirSync, createWriteStream } from "node:fs";
import { dirname, join } from "node:path";
import { pace } from "./dl-settings";

export interface PythonResolution {
  bin: string;
  source: string;
}

const HOME = process.env.HOME || "/home/z";
const ROOT = import.meta.dir;

/** AYTU project root (/home/z/my-project) — hosts the additional fallback
 *  copies: .venv (root-level venv), runtime/python (portable CPython) and
 *  voices/ (voice-model mirror). See index.ts for the voices mirror. */
const PROJECT_ROOT = join(ROOT, "..", "..");
const PROJECT_VENV_DIR = join(PROJECT_ROOT, ".venv");
const PROJECT_PORTABLE_DIR = join(PROJECT_ROOT, "runtime", "python");

export const VENV_DIR = join(ROOT, ".venv");
const VENV_FALLBACK_DIR = join(ROOT, ".venv-fallback");
const RUNTIME_DIR = join(ROOT, "runtime");
const PORTABLE_DIR = join(RUNTIME_DIR, "python");

const VENV_CANDIDATES = [
  process.env.AYTU_PYTHON || "",
  join(VENV_DIR, "bin/python"),
  join(VENV_FALLBACK_DIR, "bin/python"),
  // ---- additional fallback route: AYTU project-root copies ----
  join(PROJECT_VENV_DIR, "bin/python"),
  join(PROJECT_PORTABLE_DIR, "bin/python3"),
  join(ROOT, "pyvenv/bin/python"),
  join(HOME, ".venv/bin/python"),
  join(HOME, "aytu-venv/bin/python"),
  "/usr/local/aytu-venv/bin/python",
].filter(Boolean);

const PY_NAMES = ["python3.13", "python3.12", "python3.11", "python3.10", "python3", "python"];

// install_only tarballs (stable, keep listing several tags — first that
// responds wins). x86_64 linux covers the sandbox + Fly runtime images.
const PORTABLE_URLS = [
  "https://github.com/astral-sh/python-build-standalone/releases/download/20241016/cpython-3.12.7+20241016-x86_64-unknown-linux-gnu-install_only.tar.gz",
  "https://github.com/astral-sh/python-build-standalone/releases/download/20240415/cpython-3.12.3+20240415-x86_64-unknown-linux-gnu-install_only.tar.gz",
];

const DEPS = ["pip", "piper-tts", "onnxruntime", "numpy"];

function sh(cmd: string, timeoutMs = 120_000): { code: number; out: string } {
  try {
    const r = Bun.spawnSync({
      cmd: ["bash", "-lc", cmd],
      stdout: "pipe",
      stderr: "pipe",
      timeout: timeoutMs,
    });
    return {
      code: r.exitCode ?? 1,
      out: `${new TextDecoder().decode(r.stdout)}${new TextDecoder().decode(r.stderr)}`,
    };
  } catch {
    return { code: 1, out: "spawn failed" };
  }
}

function checkDeps(bin: string): boolean {
  // guard: Bun.spawnSync THROWS (ENOENT) on a missing binary — a missing
  // candidate must mean "no", never a crash of the whole resolver
  if (!bin || !existsSync(bin)) return false;
  try {
    const r = Bun.spawnSync({
      cmd: [bin, "-c", "import piper, onnxruntime, numpy"],
      stdout: "ignore",
      stderr: "ignore",
      timeout: 30_000,
    });
    return r.exitCode === 0;
  } catch {
    return false;
  }
}

function isExecutable(path: string): boolean {
  try {
    Bun.spawnSync({ cmd: [path, "--version"], stdout: "ignore", stderr: "ignore", timeout: 10_000 });
    const r = Bun.spawnSync({ cmd: [path, "--version"], stdout: "pipe", stderr: "pipe", timeout: 10_000 });
    const out = new TextDecoder().decode(r.stdout) + new TextDecoder().decode(r.stderr);
    return /Python 3/.test(out);
  } catch {
    return false;
  }
}

/** Bounded filesystem sweep for any Python 3 interpreter. */
function searchFilesystem(): string[] {
  const roots = [
    "/usr/bin",
    "/usr/local/bin",
    "/opt",
    "/usr/lib",
    HOME,
    join(HOME, ".local/bin"),
    ROOT,
    "/tmp",
  ];
  const script = [
    ...roots.map(
      (r) =>
        `find ${JSON.stringify(r)} -maxdepth 4 -type f \\( -name 'python3' -o -name 'python3.1*' \\) 2>/dev/null | head -40`
    ),
  ].join(" ; ");
  const { out } = sh(script, 20_000);
  const found = out
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("/") && !l.includes("/node_modules/") && !l.includes("site-packages"));
  return [...new Set(found)].slice(0, 20);
}

/** PATH search — fast, uses `command -v`. */
function searchPath(): string[] {
  const { out } = sh(PY_NAMES.map((n) => `command -v ${n} 2>/dev/null`).join(" ; "), 8_000);
  return out
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

/** pip-install deps into a venv python (or base python as fallback). */
function installDeps(targetBin: string, venvDir: string, breakSystem = false): boolean {
  const pip = join(venvDir, "bin/pip");
  if (existsSync(pip)) {
    const r = sh(`'${pip}' install -q --upgrade ${DEPS.join(" ")} 2>&1 | tail -3; echo EXIT_$?`, 300_000);
    if (r.out.includes("EXIT_0") && checkDeps(targetBin)) return true;
  }
  if (breakSystem) {
    const r = sh(
      `'${targetBin}' -m pip install -q --break-system-packages --upgrade ${DEPS.join(" ")} 2>&1 | tail -3; echo EXIT_$?`,
      300_000
    );
    if (r.out.includes("EXIT_0") && checkDeps(targetBin)) return true;
  }
  return false;
}

/** Download portable standalone CPython when the machine has none at all. */
async function downloadPortablePython(): Promise<string | null> {
  mkdirSync(RUNTIME_DIR, { recursive: true });
  for (const url of PORTABLE_URLS) {
    console.log(`[python-resolver] downloading portable python (throttled): ${url}`);
    try {
      const res = await fetch(url, { redirect: "follow" });
      if (!res.ok || !res.body) continue;
      const tgz = join(RUNTIME_DIR, "python-portable.tar.gz");
      // throttled write — same subtle profile as voice-model downloads
      const ws = createWriteStream(tgz);
      const reader = (res.body as ReadableStream<Uint8Array>).getReader();
      let got = 0;
      const startedAt = Date.now();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        if (!ws.write(buf)) await new Promise<void>((r) => ws.once("drain", () => r()));
        got += buf.length;
        await pace(got, startedAt);
      }
      await new Promise<void>((r, j) => {
        ws.end(() => r());
        ws.once("error", j);
      });
      // install_only tarball extracts to ./python/
      const ex = sh(`rm -rf ${JSON.stringify(PORTABLE_DIR)}; tar -xzf ${JSON.stringify(tgz)} -C ${JSON.stringify(RUNTIME_DIR)} && mv -f ${JSON.stringify(join(RUNTIME_DIR, "python"))} ${JSON.stringify(PORTABLE_DIR)} 2>/dev/null; ls ${JSON.stringify(PORTABLE_DIR)}/bin/python* 2>/dev/null | head -3`, 120_000);
      const bin = join(PORTABLE_DIR, "bin/python3");
      if (existsSync(bin) && isExecutable(bin)) {
        console.log(`[python-resolver] portable python ready: ${bin}`);
        return bin;
      }
      console.log(`[python-resolver] extract failed: ${ex.out.slice(-200)}`);
    } catch (e) {
      console.log(`[python-resolver] download failed: ${e}`);
    }
  }
  return null;
}

/** Background clone .venv → .venv-fallback (fire-and-forget, one-shot).
 *  Also refreshes the AYTU project-root copy (/home/z/my-project/.venv)
 *  whenever a healthy venv exists somewhere else — the root copy is the
 *  additional fallback route that survives service-directory wipes. */
function ensureFallbackClone() {
  if (existsSync(join(VENV_DIR, "bin/python"))) {
    if (!existsSync(join(VENV_FALLBACK_DIR, "bin/python"))) {
      console.log("[python-resolver] cloning .venv → .venv-fallback (background)");
      Bun.spawn({
        cmd: [
          "bash",
          "-lc",
          `cp -a ${JSON.stringify(VENV_DIR)} ${JSON.stringify(VENV_FALLBACK_DIR + ".tmp")} && mv -f ${JSON.stringify(VENV_FALLBACK_DIR + ".tmp")} ${JSON.stringify(VENV_FALLBACK_DIR)} 2>/dev/null || rm -rf ${JSON.stringify(VENV_FALLBACK_DIR + ".tmp")}`,
        ],
        stdout: "ignore",
        stderr: "ignore",
      });
    }
    ensureProjectRootClone(VENV_DIR);
    return;
  }
  // service .venv is gone — the root-level copy can fast-restore it, or any
  // other healthy venv (e.g. ~/.venv) can seed the root copy.
  const donors = [join(PROJECT_VENV_DIR, "bin/python"), join(HOME, ".venv/bin/python")];
  for (const d of donors) {
    if (checkDeps(d)) {
      ensureProjectRootClone(dirname(d));
      // also restore the service-local .venv from the root copy (fast path,
      // no pip) — cp preserves the venv layout; the copy is picked up as a
      // candidate on the NEXT resolve, this resolve already returned the donor.
      Bun.spawn({
        cmd: ["bash", "-lc", `cp -a ${JSON.stringify(dirname(d))} ${JSON.stringify(VENV_DIR + ".tmp")} && mv -f ${JSON.stringify(VENV_DIR + ".tmp")} ${JSON.stringify(VENV_DIR)} 2>/dev/null || rm -rf ${JSON.stringify(VENV_DIR + ".tmp")}`],
        stdout: "ignore",
        stderr: "ignore",
      });
      break;
    }
  }
}

/** Clone a healthy venv dir → /home/z/my-project/.venv (one-shot, guarded). */
function ensureProjectRootClone(src?: string) {
  if (existsSync(join(PROJECT_VENV_DIR, "bin/python"))) return; // root copy already present
  const donor = src || VENV_DIR;
  if (donor === PROJECT_VENV_DIR) return;
  if (!existsSync(join(donor, "bin/python"))) return;
  if (!existsSync(join(donor, "pyvenv.cfg"))) return; // only real venvs clone cleanly
  console.log(`[python-resolver] cloning ${donor} → project-root .venv (background)`);
  Bun.spawn({
    cmd: [
      "bash",
      "-lc",
      `cp -a ${JSON.stringify(donor)} ${JSON.stringify(PROJECT_VENV_DIR + ".tmp")} && mv -f ${JSON.stringify(PROJECT_VENV_DIR + ".tmp")} ${JSON.stringify(PROJECT_VENV_DIR)} 2>/dev/null || rm -rf ${JSON.stringify(PROJECT_VENV_DIR + ".tmp")}`,
    ],
    stdout: "ignore",
    stderr: "ignore",
  });
}

let lastResolution: PythonResolution | null = null;

export function getLastResolution(): PythonResolution | null {
  return lastResolution;
}

/**
 * Full resolution pipeline. Returns a python that can `import piper` or null.
 * Never throws — reports via console + return value.
 */
export async function resolvePythonDeps(
  onState?: (state: "searching" | "installing" | "downloading" | "ready" | "error", detail?: string) => void
): Promise<PythonResolution | null> {
  onState?.("searching");

  // ---- 1. candidate venvs (fast path) ----
  for (const c of VENV_CANDIDATES) {
    if (checkDeps(c)) {
      console.log(`[python-resolver] ready (candidate): ${c}`);
      lastResolution = { bin: c, source: "candidate" };
      ensureFallbackClone();
      onState?.("ready", c);
      return lastResolution;
    }
  }

  // ---- 2. PATH search ----
  const fromPath = searchPath().filter(isExecutable);
  for (const bin of fromPath) {
    if (checkDeps(bin)) {
      console.log(`[python-resolver] ready (PATH): ${bin}`);
      lastResolution = { bin, source: "path" };
      ensureFallbackClone();
      onState?.("ready", bin);
      return lastResolution;
    }
  }

  // ---- 3. filesystem search ----
  const fromFs = searchFilesystem().filter(isExecutable);
  const baseCandidates = [...new Set([...fromPath, ...fromFs])];
  console.log(`[python-resolver] base interpreters found: ${baseCandidates.length}`);

  // ---- 4. repair the project-local venv with the first base python ----
  // prefer the AYTU project-root portable copy as venv base (self-contained,
  // independent of any system interpreter) before system candidates
  const rootPortableBin = join(PROJECT_PORTABLE_DIR, "bin/python3");
  const basePool = [rootPortableBin, ...baseCandidates].filter(
    (b) => b && (b === rootPortableBin ? isExecutable(b) : true)
  );
  let base = basePool[0] || "";
  // ---- 4b. repair-in-place: the root-level venv exists but lost its deps
  // (partial wipe) — pip straight into it; no new venv needed ----
  if (existsSync(join(PROJECT_VENV_DIR, "bin/python"))) {
    const rootBin = join(PROJECT_VENV_DIR, "bin/python");
    onState?.("installing", rootBin);
    if (installDeps(rootBin, PROJECT_VENV_DIR) && checkDeps(rootBin)) {
      console.log(`[python-resolver] ready (root venv repaired): ${rootBin}`);
      lastResolution = { bin: rootBin, source: "root-venv-repaired" };
      ensureFallbackClone();
      onState?.("ready", rootBin);
      return lastResolution;
    }
  }

  if (base) {
    onState?.("installing", base);
    sh(`'${base}' -m venv '${VENV_DIR}' 2>/dev/null || '${base}' -m venv --without-pip '${VENV_DIR}'`, 120_000);
    const venvBin = join(VENV_DIR, "bin/python");
    if (existsSync(venvBin)) {
      // --without-pip fallback: bootstrap pip via ensurepip
      if (!existsSync(join(VENV_DIR, "bin/pip"))) {
        sh(`'${venvBin}' -m ensurepip --upgrade 2>&1 | tail -2`, 120_000);
      }
      if (installDeps(venvBin, VENV_DIR)) {
        console.log(`[python-resolver] ready (repaired venv): ${venvBin}`);
        lastResolution = { bin: venvBin, source: "repaired-venv" };
        ensureFallbackClone();
        onState?.("ready", venvBin);
        return lastResolution;
      }
    }
    // last-ditch: install straight into the base interpreter
    if (installDeps(base, VENV_DIR, true) && checkDeps(base)) {
      console.log(`[python-resolver] ready (base system install): ${base}`);
      lastResolution = { bin: base, source: "base-system" };
      onState?.("ready", base);
      return lastResolution;
    }
  }

  // ---- 5. auto-download portable python ----
  // install it at the AYTU PROJECT ROOT too (/home/z/my-project/runtime/python)
  // so the root-level copy is the durable fallback for future wipes
  onState?.("downloading");
  const portable = await downloadPortablePython();
  if (portable) {
    onState?.("installing", portable);
    sh(`'${portable}' -m venv '${VENV_DIR}'`, 120_000);
    const venvBin = join(VENV_DIR, "bin/python");
    if (existsSync(venvBin) && installDeps(venvBin, VENV_DIR)) {
      console.log(`[python-resolver] ready (downloaded python): ${venvBin}`);
      lastResolution = { bin: venvBin, source: "downloaded" };
      ensureFallbackClone();
      onState?.("ready", venvBin);
      return lastResolution;
    }
    if (checkDeps(portable)) {
      lastResolution = { bin: portable, source: "downloaded-direct" };
      onState?.("ready", portable);
      return lastResolution;
    }
  }

  onState?.("error", "no usable python runtime found or installed");
  return null;
}
