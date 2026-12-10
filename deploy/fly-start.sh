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

# idempotent schema sync (volume dbs from older deploys lack newer columns).
# Uses python3's builtin sqlite3 — zero extra dependencies.
python3 - <<'EOF'
import sqlite3
try:
    db = sqlite3.connect("/data/aytu.db")
    cols = {r[1] for r in db.execute("PRAGMA table_info('Profile')")}
    add = {
        "simpleMode": "BOOLEAN NOT NULL DEFAULT 0",
        "screenReader": "BOOLEAN NOT NULL DEFAULT 0",
        "altText": "BOOLEAN NOT NULL DEFAULT 1",
        "textScale": "REAL NOT NULL DEFAULT 1.0",
        "uiZoom": "REAL NOT NULL DEFAULT 1.0",
        "colorBlind": "TEXT NOT NULL DEFAULT 'none'",
        "birthDate": "TEXT",
        "bloodType": "TEXT",
        "allergies": "TEXT",
        "medications": "TEXT",
        "medicalNotes": "TEXT",
        "doctorName": "TEXT",
        "doctorPhone": "TEXT",
        "homeAddress": "TEXT",
        "schoolName": "TEXT",
        "parentName": "TEXT",
        "parentPhone": "TEXT",
        "insuranceNumber": "TEXT",
    }
    n = 0
    for col, ddl in add.items():
        if col not in cols:
            db.execute(f"ALTER TABLE Profile ADD COLUMN {col} {ddl}")
            n += 1
    db.commit()
    db.close()
    print(f"[aytu] schema sync: {n} column(s) added")
except Exception as e:
    print(f"[aytu] schema sync skipped: {e}")
EOF

# TTS mini-service (piper + MMS, ALL local voices)
cd /app/mini-services/aytu-tts
setsid nohup bun index.ts > /tmp/aytu-tts.log 2>&1 < /dev/null &
echo "[aytu] aytu-tts starting (log: /tmp/aytu-tts.log)"

# Next.js standalone server (foreground)
cd /app
exec node server.js
