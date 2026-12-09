#!/usr/bin/env python3
"""
Upload all installed voice models to a Cloudflare R2 bucket (backup location
#3; requires R2 to be enabled in the Cloudflare Dashboard first — the S3 API
endpoint needs TLS that this sandbox egress sometimes blocks too, so this
script is also safe to run from any machine with the R2 credentials).

Usage:
  R2_KEY=... R2_SECRET=... python3 scripts/r2-upload-voices.py
  (or: /home/z/.venv/bin/python scripts/r2-upload-voices.py)

After uploading, regenerate the manifest with the public r2.dev URL:
  bun scripts/build-voice-manifest.ts --r2-base https://pub-XXXX.r2.dev
(then restart mini-services/aytu-tts to pick it up).

The bucket "aytu-voices" is created if missing. Files mirror the local layout:
  <bucket>/kk/kk_KZ-issai-high.onnx, <bucket>/kk/mms-kaz-tokens.txt, …
"""
import os
import sys

import boto3
from botocore.config import Config

ENDPOINT = os.environ.get(
    "R2_ENDPOINT",
    "https://a8842cb0e8f810f21b479c7da852df17.r2.cloudflarestorage.com",
)
KEY = os.environ.get("R2_KEY", "")
SECRET = os.environ.get("R2_SECRET", "")
BUCKET = os.environ.get("R2_BUCKET", "aytu-voices")
VOICES_DIR = os.path.join(os.path.dirname(__file__), "..", "mini-services", "aytu-tts", "voices")

if not KEY or not SECRET:
    sys.exit("R2_KEY / R2_SECRET env vars required (see upload/APIKeys.txt)")

s3 = boto3.client(
    "s3",
    endpoint_url=ENDPOINT,
    aws_access_key_id=KEY,
    aws_secret_access_key=SECRET,
    config=Config(signature_version="s3v4", region_name="auto"),
)

# 1. bucket (create if missing — needs R2 enabled + terms accepted in dashboard)
try:
    buckets = [b["Name"] for b in s3.list_buckets().get("Buckets", [])]
except Exception as e:
    sys.exit(f"cannot list buckets (R2 not enabled?): {e}")
if BUCKET not in buckets:
    print(f"creating bucket {BUCKET}…")
    s3.create_bucket(Bucket=BUCKET)
    # public read via r2.dev subdomain (announced in the response of get_bucket)
else:
    print(f"bucket {BUCKET} exists")

# 2. upload every voice file (+ manifest), mirroring local paths
uploaded = 0
for root, _dirs, files in os.walk(VOICES_DIR):
    if "/.tmp" in root or "/.installed" in root:
        continue
    for fn in sorted(files):
        if not (fn.endswith(".onnx") or fn.endswith(".onnx.json") or fn.endswith("-tokens.txt") or fn == "voices.json"):
            continue
        local = os.path.join(root, fn)
        key = os.path.relpath(local, VOICES_DIR)
        size = os.path.getsize(local)
        print(f"  {key} ({size/1e6:.1f} MB)…", flush=True)
        s3.upload_file(local, BUCKET, key)
        uploaded += 1

print(f"done: {uploaded} objects -> s3://{BUCKET}/")
print("next: enable public access in the R2 dashboard, then")
print("  bun scripts/build-voice-manifest.ts --r2-base https://pub-XXXX.r2.dev")
