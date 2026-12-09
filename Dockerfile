# =============================================================================
# AYTU+ — TTS voice API image (Render + any Docker host).
# Context: repository root. The app itself is a serverless-friendly Next.js
# app — this image hosts the VOICE API (selfhost/ server: node MMS engine +
# python piper engine, all voices preloaded at build).
#
# Render:   created automatically from this file (service "aytu-tts").
# Local:    docker build -t aytu-tts . && docker run -p 3031:3031 aytu-tts
# Fly app:  use Dockerfile.fly (full app + voice service in one container).
# =============================================================================

FROM node:22-bookworm-slim

# python for the piper engine
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-venv curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# node engine + selfhost server (single file)
COPY selfhost/package.json selfhost/server.mjs selfhost/worker.py selfhost/voices.json ./
RUN npm install --no-audit --no-fund --loglevel=error

# python engine (piper-tts) — optional at runtime, ready here
RUN python3 -m venv pyvenv \
  && ./pyvenv/bin/pip install --no-cache-dir --quiet --upgrade pip \
  && ./pyvenv/bin/pip install --no-cache-dir --quiet piper-tts onnxruntime numpy

# preload voices at build time (fast cold starts + survives restarts — the
# runtime disk is EPHEMERAL on Render free, so bake everything into the image)
# override with: --build-arg PRELOAD_VOICES=kk-issai,kk-mms
ARG PRELOAD_VOICES=all
ENV PRELOAD_VOICES=${PRELOAD_VOICES}
RUN mkdir -p voices/kk voices/uz voices/ru \
  && python3 - <<'EOF'
import json, urllib.request, os
m = json.load(open('voices.json'))
want = set(os.environ.get('PRELOAD_VOICES', '').split(','))
for v in m['voices']:
    if want and 'all' not in want and v['id'] not in want:
        continue
    for f in v['files']:
        dest = os.path.join('voices', f['path'])
        if os.path.exists(dest) and os.path.getsize(dest) == f['size']:
            continue
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        for src in reversed(f['sources']):
            try:
                print('downloading', f['path'], '…', flush=True)
                urllib.request.urlretrieve(src['url'], dest)
                break
            except Exception as e:
                print('  failed:', e, flush=True)
EOF

# Render sets PORT; selfhost also honors PORT
ENV PORT=3031
EXPOSE 3031
CMD ["node", "server.mjs"]
