#!/usr/bin/env bash
# =============================================================================
# AYTU+ self-hosted TTS API — ONE-CLICK installer (macOS / Linux / WSL)
#
#   curl -fsSL https://raw.githubusercontent.com/emixor/aytu/main/selfhost/install.sh | bash
#
# What it does:
#   1. downloads the selfhost/ folder from GitHub
#   2. installs the Node engine dependency (onnxruntime-web — no Python needed)
#   3. (optional, --with-python) installs piper-tts for the high-quality
#      piper voices (kk-issai-high, ru)
#   4. starts the API on http://localhost:3031
#
# Requirements: node >= 18 (or bun). Everything else is downloaded for you.
# =============================================================================
set -euo pipefail

DIR="$HOME/.aytu-tts"
REPO="https://github.com/emixor/aytu"
BRANCH="main"
WITH_PYTHON=0
[[ "${1:-}" == "--with-python" ]] && WITH_PYTHON=1

say() { printf '\033[1;32m[aytu]\033[0m %s\n' "$*"; }

# --- locate a JS runtime -----------------------------------------------------
NODE_BIN=""
if command -v node >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
elif command -v bun >/dev/null 2>&1; then
  NODE_BIN="$(command -v bun)"
else
  echo "ERROR: node (>=18) or bun is required. Install from https://nodejs.org"
  exit 1
fi
say "runtime: $NODE_BIN ($($NODE_BIN --version 2>/dev/null || echo bun))"

# --- download ----------------------------------------------------------------
if [[ -d "$DIR/selfhost" ]]; then
  say "updating existing install at $DIR"
  (cd "$DIR" && git pull --ff-only 2>/dev/null) || true
else
  say "downloading AYTU selfhost ($BRANCH) → $DIR"
  mkdir -p "$DIR"
  if command -v git >/dev/null 2>&1; then
    git clone --depth 1 --branch "$BRANCH" "$REPO" "$DIR"
  else
    curl -fsSL "https://github.com/emixor/aytu/archive/refs/heads/$BRANCH.tar.gz" \
      | tar -xz -C "$DIR" --strip-components=1
  fi
fi
cd "$DIR/selfhost"

# --- node engine deps --------------------------------------------------------
say "installing onnxruntime-web (Node TTS engine — no Python required)"
if [[ "$NODE_BIN" == *bun ]]; then
  bun install
else
  npm install --no-audit --no-fund --loglevel=error
fi

# --- optional python piper ---------------------------------------------------
if [[ "$WITH_PYTHON" == "1" ]]; then
  say "installing piper-tts (high-quality Kazakh/Russian piper voices)"
  if ! command -v python3 >/dev/null 2>&1; then
    echo "WARNING: python3 not found — skipping piper (MMS voices still work)"
  else
    python3 -m venv pyvenv
    ./pyvenv/bin/pip install --quiet --upgrade pip
    ./pyvenv/bin/pip install --quiet piper-tts onnxruntime numpy
    say "piper installed into selfhost/pyvenv"
  fi
fi

# --- start -------------------------------------------------------------------
PORT="${PORT:-3031}"
say "starting the TTS API on http://localhost:${PORT}"
say "then in the AYTU app: Parent → Voice → Custom TTS API → http://localhost:${PORT}"
if [[ "$NODE_BIN" == *bun ]]; then
  exec bun server.mjs
else
  exec node server.mjs
fi
