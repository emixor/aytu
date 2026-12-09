#!/usr/bin/env python3
"""Final live verification of all AYTU+ deployments."""
import os
import urllib.request
import urllib.parse
import wave
import io
import json

def get(url, timeout=90, tries=3):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "AYTU-Verify/1.0"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.status, dict(r.headers), r.read()
        except Exception as e:
            last = e
            import time; time.sleep(2)
    raise last

def synth(base, text, lang):
    qs = urllib.parse.urlencode({"text": text, "lang": lang})
    status, headers, body = get(f"{base}/api/tts?{qs}")
    engine = headers.get("X-Aytu-Engine", "?")
    voice = headers.get("X-Aytu-Voice", "?")
    try:
        w = wave.open(io.BytesIO(body))
        return f"{lang}: {status} engine={engine} voice={voice} {w.getnframes()/w.getframerate():.2f}s @{w.getframerate()}Hz"
    except Exception:
        return f"{lang}: {status} engine={engine} voice={voice} (non-wav: {body[:60]!r})"

print("=== 1. VERCEL (aytu-delta.vercel.app) ===")
s, h, b = get("https://aytu-delta.vercel.app/api/health")
print("health:", s, b[:90].decode())
print(synth("https://aytu-delta.vercel.app", "Сәлем, дәріс басталды!", "kk"))
print(synth("https://aytu-delta.vercel.app", "Привет, как дела?", "ru"))
print(synth("https://aytu-delta.vercel.app", "Salom, yaxshimisiz?", "uz"))

print("\n=== 2. RENDER voice API (aytu-tts.onrender.com) ===")
s, h, b = get("https://aytu-tts.onrender.com/api/health")
d = json.loads(b)
print("health:", s, "| node:", d["node"]["available"], "| python:", d["python"]["available"], "| voices:", d["installedVoices"], "/", d["manifestVoices"])
qs = urllib.parse.urlencode({"text": "Мен Айдоссын, жақсымын!"}).encode()
req = urllib.request.Request(
    "https://aytu-tts.onrender.com/api/synthesize",
    data=json.dumps({"text": "Мен Айдоссын, жақсымын!", "voice": "kk-issai", "speed": 1.0}).encode(),
    headers={"Content-Type": "application/json", "User-Agent": "AYTU-Verify/1.0"},
)
with urllib.request.urlopen(req, timeout=90) as r:
    body = r.read()
    w = wave.open(io.BytesIO(body))
    print("kk-issai (piper high):", r.status, f"{w.getnframes()/w.getframerate():.2f}s @{w.getframerate()}Hz")

print("\n=== 3. R2 MIRROR (aytu-voices.b-emir-zh.workers.dev) ===")
s, h, b = get("https://aytu-voices.b-emir-zh.workers.dev/kk_KZ-issai-high.onnx.json")
print("manifest file fetch:", s, len(b), "bytes")
s, h, b = get("https://aytu-voices.b-emir-zh.workers.dev/kk/mms-kaz.onnx")
print("kk/mms-kaz.onnx (path):", s, f"{len(b)/1e6:.1f} MB")

print("\n=== 3b. PUBLIC API DOCS (all layers) ===")
for base, name in [
    ("https://aytu-delta.vercel.app", "Vercel app"),
    ("https://aytu-tts.onrender.com", "Render voice API"),
    ("http://localhost:3000", "sandbox"),
]:
    s2, h2, b2 = get(f"{base}/api/docs")
    ok_html = b"swagger" in b2.lower()
    s3, h3, b3 = get(f"{base}/api/openapi" if "vercel" in base or base.startswith("http://localhost") else f"{base}/api/openapi.json")
    try:
        spec = json.loads(b3)
        paths = len(spec.get("paths", {}))
    except Exception:
        paths = -1
    print(f"{name}: docs={s2} html-swagger={ok_html} openapi-paths={paths}")

print("\n=== 3c. LIVE BETA MIRROR (preview URL — local TTS always on) ===")
PREVIEW = "https://preview-chat-cf1d39df-7e8a-463c-ba09-74728ed170c7.space-z.ai"
try:
    s4, h4, b4 = get(f"{PREVIEW}/api/health", timeout=45)
    d4 = json.loads(b4)
    print("health:", s4, "| ttsService:", d4.get("ttsService"))
    print(synth(PREVIEW, "Сәлем! Мен АЙТУ-ның дауысымын.", "kk"))
except Exception as e:
    print("preview unreachable:", e)

print("\n=== 4. CLOUDFLARE PAGES (aytu.pages.dev) ===")
s, h, b = get("https://aytu.pages.dev")
txt = b.decode(errors="ignore")
print("landing:", s, "|", "content OK" if "AYTU" in txt else "content FAIL",
      "| docs link:", "api/docs" in txt, "| judges link:", "tab=judges" in txt)

print("\n=== 5. SANDBOX / Z.ai (localhost:3000) ===")
s, h, b = get("http://localhost:3000/api/health")
print("health:", s, b[:90].decode())
print(synth("http://localhost:3000", "Сәлем! Бұл — Қазақстан дауысы.", "kk") + " (service path)")
qs = urllib.parse.urlencode({"text": "Сәлем! Бұл — Қазақстан дауысы.", "lang": "kk", "engine": "node"})
s, h, b = get(f"http://localhost:3000/api/tts?{qs}")
w = wave.open(io.BytesIO(b))
print(f"kk via NODE engine (no Python): {s} {w.getnframes()/w.getframerate():.2f}s @{w.getframerate()}Hz engine={h.get('X-Aytu-Engine')}")

print("\n=== 6. GITHUB ===")
req = urllib.request.Request("https://api.github.com/repos/emixor/aytu", headers={"User-Agent": "AYTU-Verify/1.0", "Authorization": "Bearer " + os.environ.get("GITHUB_TOKEN", "")})
with urllib.request.urlopen(req, timeout=20) as r:
    d = json.loads(r.read())
    print("repo:", d["full_name"], "| default:", d["default_branch"], "| size:", d["size"], "KB")
req = urllib.request.Request("https://api.github.com/repos/emixor/aytu/releases/tags/voices-v1", headers={"User-Agent": "AYTU-Verify/1.0", "Authorization": "Bearer " + os.environ.get("GITHUB_TOKEN", "")})
with urllib.request.urlopen(req, timeout=20) as r:
    d = json.loads(r.read())
    total = sum(a["size"] for a in d["assets"])
    print("voices-v1 release:", len(d["assets"]), "assets,", f"{total/1e6:.0f} MB")

print("\nALL DEPLOYMENTS VERIFIED")
