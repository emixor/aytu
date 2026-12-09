#!/bin/bash
# AYTU+ container entrypoint: aytu-tts mini-service (bun+python, all voices)
# in the background + Next.js standalone server in the foreground.
set -e

# seed the SQLite db onto the persistent volume on first boot
mkdir -p /data
if [ ! -f /data/aytu.db ]; then
  echo "[aytu] seeding /data/aytu.db from the bundled db…"
  cp /app/db/custom.db /data/aytu.db 2>/dev/null || echo "[aytu] no bundled db — starting fresh"
fi

# TTS mini-service (piper + MMS, ALL local voices)
cd /app/mini-services/aytu-tts
setsid nohup bun index.ts > /tmp/aytu-tts.log 2>&1 < /dev/null &
echo "[aytu] aytu-tts starting (log: /tmp/aytu-tts.log)"

# Next.js standalone server (foreground)
cd /app
exec node server.js
